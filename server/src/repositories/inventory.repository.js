'use strict';

const db               = require('../config/database');
const { enqueueWrite } = require('../utils/dualWrite');
const { generateId }   = require('../utils/crypto');


async function findProductById(productId) {
  return db.queryOne(
    `SELECT p.*, pc.name AS category_name,
            i.quantity, i.low_stock_threshold
       FROM products p
       LEFT JOIN product_categories pc ON pc.category_id = p.category_id
       LEFT JOIN inventory i           ON i.product_id   = p.product_id
                                      AND i.tenant_id    = p.tenant_id
      WHERE p.product_id = ?`,
    [productId],
  );
}

async function findProductsByTenant(tenantId, { categoryId, sku, activeOnly = true, page = 1, limit = 20 } = {}) {
  const offset     = (page - 1) * limit;
  const conditions = ['p.tenant_id = ?'];
  const params     = [tenantId];

  if (activeOnly)  { conditions.push('p.is_active = 1'); }
  if (categoryId)  { conditions.push('p.category_id = ?'); params.push(categoryId); }
  if (sku) { conditions.push('LOWER(p.sku) = LOWER(?)'); params.push(sku); }

  const where = `WHERE ${conditions.join(' AND ')}`;

  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT p.product_id, p.tenant_id, p.category_id, p.name, p.sku,
              p.description, p.unit_price, p.is_serialized, p.is_active,
              pc.name AS category_name,
              COALESCE(i.quantity, 0)             AS quantity,
              COALESCE(i.low_stock_threshold, 5)  AS low_stock_threshold
         FROM products p
         LEFT JOIN product_categories pc ON pc.category_id = p.category_id
         LEFT JOIN inventory i           ON i.product_id   = p.product_id
                                        AND i.tenant_id    = p.tenant_id
         ${where}
        ORDER BY p.name ASC
        LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*) AS total FROM products p ${where}`, params),
  ]);

  return { rows, total };
}

async function createProduct({ tenantId, categoryId, name, sku, description, unitPrice, isSerialized }) {
  const productId = generateId();
  const payload   = {
    product_id:   productId,
    tenant_id:    tenantId,
    category_id:  categoryId   ?? null,
    name,
    sku:          sku          ?? null,
    description:  description  ?? null,
    unit_price:   unitPrice    ?? 0,
    is_serialized: isSerialized ? 1 : 0,
    is_active:    1,
  };

  await db.query(
    `INSERT INTO products
       (product_id, tenant_id, category_id, name, sku, description, unit_price, is_serialized, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [payload.product_id, payload.tenant_id, payload.category_id, payload.name,
     payload.sku, payload.description, payload.unit_price, payload.is_serialized, payload.is_active],
  );


  const inventoryId = generateId();
  await db.query(
    `INSERT INTO inventory (inventory_id, tenant_id, product_id, quantity)
     VALUES (?, ?, ?, 0)`,
    [inventoryId, tenantId, productId],
  );

  enqueueWrite({ collection: 'products',   operation: 'INSERT', payload, primaryKey: productId, tenantId });
  enqueueWrite({ collection: 'inventory',  operation: 'INSERT', payload: { inventory_id: inventoryId, tenant_id: tenantId, product_id: productId, quantity: 0 }, primaryKey: inventoryId, tenantId });

  return productId;
}

async function updateProduct(productId, tenantId, fields) {
  const allowed = ['name', 'sku', 'description', 'unit_price', 'category_id', 'is_active'];
  const updates = Object.entries(fields).filter(([k]) => allowed.includes(k)).map(([k]) => `${k} = ?`);
  if (!updates.length) return false;
  const values = Object.entries(fields).filter(([k]) => allowed.includes(k)).map(([, v]) => v);
  await db.query(
    `UPDATE products SET ${updates.join(', ')}, updated_at = NOW()
      WHERE product_id = ? AND tenant_id = ?`,
    [...values, productId, tenantId],
  );
  enqueueWrite({ collection: 'products', operation: 'UPDATE', payload: { product_id: productId, tenant_id: tenantId, ...fields }, primaryKey: productId, tenantId });
  return true;
}


async function adjustStock({ tenantId, productId, branchId, movementType, quantity,
                             referenceType, referenceId, notes, createdBy }) {
  return db.withTransaction(async (conn) => {
    // Lock the inventory row
    const inv = await db.queryOne(
      'SELECT inventory_id, quantity FROM inventory WHERE tenant_id = ? AND product_id = ? FOR UPDATE',
      [tenantId, productId],
      conn,
    );

    if (!inv) throw Object.assign(new Error('Inventory record not found'), { statusCode: 404 });

    const quantityBefore = inv.quantity;
    const quantityAfter  = quantityBefore + quantity;

    if (quantityAfter < 0) {
      throw Object.assign(
        new Error(`Insufficient stock. Available: ${quantityBefore}, requested: ${Math.abs(quantity)}`),
        { statusCode: 409 },
      );
    }


    await db.query(
      'UPDATE inventory SET quantity = ? WHERE inventory_id = ?',
      [quantityAfter, inv.inventory_id],
      conn,
    );


    const movementId = generateId();
    await db.query(
      `INSERT INTO stock_movements
         (movement_id, tenant_id, product_id, branch_id, movement_type,
          quantity, quantity_before, quantity_after, reference_type, reference_id, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [movementId, tenantId, productId, branchId ?? null, movementType,
       quantity, quantityBefore, quantityAfter,
       referenceType ?? null, referenceId ?? null, notes ?? null, createdBy ?? null],
      conn,
    );

    enqueueWrite({ collection: 'inventory', operation: 'UPDATE', payload: { tenant_id: tenantId, product_id: productId, quantity: quantityAfter }, primaryKey: inv.inventory_id, tenantId });
    enqueueWrite({ collection: 'stock_movements', operation: 'INSERT', payload: { movement_id: movementId, tenant_id: tenantId, product_id: productId, movement_type: movementType, quantity, quantity_before: quantityBefore, quantity_after: quantityAfter }, primaryKey: movementId, tenantId });

    return { movementId, quantityBefore, quantityAfter };
  });
}


async function getMovements(tenantId, { productId, branchId, movementType, page = 1, limit = 20 } = {}) {
  const offset     = (page - 1) * limit;
  const conditions = ['sm.tenant_id = ?'];
  const params     = [tenantId];

  if (productId)    { conditions.push('sm.product_id    = ?'); params.push(productId); }
  if (branchId)     { conditions.push('sm.branch_id     = ?'); params.push(branchId); }
  if (movementType) { conditions.push('sm.movement_type = ?'); params.push(movementType); }

  const where = `WHERE ${conditions.join(' AND ')}`;

  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT sm.movement_id, sm.movement_type, sm.quantity,
              sm.quantity_before, sm.quantity_after,
              sm.reference_type, sm.reference_id, sm.notes, sm.created_at,
              p.name  AS product_name,
              b.name  AS branch_name,
              u.name  AS created_by_name
         FROM stock_movements sm
         JOIN products p        ON p.product_id = sm.product_id
         LEFT JOIN branches b   ON b.branch_id  = sm.branch_id
         LEFT JOIN users u      ON u.user_id     = sm.created_by
         ${where}
        ORDER BY sm.created_at DESC
        LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*) AS total FROM stock_movements sm ${where}`, params),
  ]);

  return { rows, total };
}



async function getLowStockProducts(tenantId) {
  return db.query(
    `SELECT p.product_id, p.name, p.sku, i.quantity, i.low_stock_threshold
       FROM inventory i
       JOIN products p ON p.product_id = i.product_id
      WHERE i.tenant_id = ?
        AND p.is_active = 1
        AND i.quantity <= i.low_stock_threshold
      ORDER BY i.quantity ASC`,
    [tenantId],
  );
}



async function createTransfer({ tenantId, fromBranchId, toBranchId, items, notes, createdBy }) {
  return db.withTransaction(async (conn) => {
    const transferId = generateId();

    await db.query(
      `INSERT INTO stock_transfers
         (transfer_id, tenant_id, from_branch_id, to_branch_id, status, notes, created_by)
       VALUES (?, ?, ?, ?, 'draft', ?, ?)`,
      [transferId, tenantId, fromBranchId ?? null, toBranchId, notes ?? null, createdBy ?? null],
      conn,
    );

    for (const item of items) {
      await db.query(
        `INSERT INTO stock_transfer_items (item_id, transfer_id, product_id, quantity_sent)
         VALUES (?, ?, ?, ?)`,
        [generateId(), transferId, item.productId, item.quantity],
        conn,
      );
    }

    enqueueWrite({ collection: 'stock_transfers', operation: 'INSERT', payload: { transfer_id: transferId, tenant_id: tenantId, from_branch_id: fromBranchId, to_branch_id: toBranchId, status: 'draft' }, primaryKey: transferId, tenantId });

    return transferId;
  });
}

async function findTransferById(transferId, tenantId) {
  const transfer = await db.queryOne(
    `SELECT st.*,
            fb.name AS from_branch_name,
            tb.name AS to_branch_name
       FROM stock_transfers st
       LEFT JOIN branches fb ON fb.branch_id = st.from_branch_id
       JOIN  branches tb     ON tb.branch_id = st.to_branch_id
      WHERE st.transfer_id = ? AND st.tenant_id = ?`,
    [transferId, tenantId],
  );

  if (!transfer) return null;

  const items = await db.query(
    `SELECT sti.item_id, sti.product_id, sti.quantity_sent, sti.quantity_received,
             p.name AS product_name, p.sku
       FROM stock_transfer_items sti
       JOIN products p ON p.product_id = sti.product_id
      WHERE sti.transfer_id = ?`,
    [transferId],
  );

  return { ...transfer, items };
}

async function findTransfersByTenant(tenantId, { status, branchIds, page = 1, limit = 20 } = {}) {
  const offset     = (page - 1) * limit;
  const conditions = ['st.tenant_id = ?'];
  const params     = [tenantId];
  if (status) { conditions.push('st.status = ?'); params.push(status); }
  if (branchIds !== null && branchIds !== undefined) {
    if (!branchIds.length) {
      conditions.push('1 = 0');
    } else {
      const placeholders = branchIds.map(() => '?').join(',');
      conditions.push(`(st.from_branch_id IN (${placeholders}) OR st.to_branch_id IN (${placeholders}))`);
      params.push(...branchIds, ...branchIds);
    }
  }
  const where = `WHERE ${conditions.join(' AND ')}`;

  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT st.transfer_id, st.from_branch_id, st.to_branch_id, st.status, st.notes, st.created_at, st.dispatched_at, st.received_at,
              fb.name AS from_branch_name, tb.name AS to_branch_name,
              (SELECT COALESCE(SUM(quantity_sent), 0) FROM stock_transfer_items sti WHERE sti.transfer_id = st.transfer_id) AS item_count
         FROM stock_transfers st
         LEFT JOIN branches fb ON fb.branch_id = st.from_branch_id
         JOIN  branches tb     ON tb.branch_id  = st.to_branch_id
         ${where}
        ORDER BY st.created_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*) AS total FROM stock_transfers st ${where}`, params),
  ]);

  return { rows, total };
}

async function updateTransferStatus(transferId, tenantId, { status, userId, receivedItems }) {
  await db.withTransaction(async (conn) => {
    const extra = {};
    if (status === 'dispatched') { extra.dispatched_at = new Date(); extra.dispatched_by = userId; }
    if (status === 'received')   { extra.received_at   = new Date(); extra.received_by   = userId; }

    const setClauses = ['status = ?', 'updated_at = NOW()'];
    const setValues  = [status];
    for (const [k, v] of Object.entries(extra)) { setClauses.push(`${k} = ?`); setValues.push(v); }

    await db.query(
      `UPDATE stock_transfers SET ${setClauses.join(', ')} WHERE transfer_id = ? AND tenant_id = ?`,
      [...setValues, transferId, tenantId],
      conn,
    );


    if (receivedItems?.length) {
      for (const item of receivedItems) {
        await db.query(
          'UPDATE stock_transfer_items SET quantity_received = ? WHERE item_id = ? AND transfer_id = ?',
          [item.quantityReceived, item.itemId, transferId],
          conn,
        );
      }
    }
  });

  enqueueWrite({ collection: 'stock_transfers', operation: 'UPDATE', payload: { transfer_id: transferId, tenant_id: tenantId, status }, primaryKey: transferId, tenantId });
}

async function findProductBySku(tenantId, sku) {
  return db.queryOne(
    `SELECT p.product_id, p.tenant_id, p.category_id, p.name, p.sku,
            p.description, p.unit_price, p.is_serialized, p.is_active
       FROM products p
      WHERE p.tenant_id = ? AND p.sku = ? AND p.is_active = 1
      LIMIT 1`,
    [tenantId, sku],
  );
}

module.exports = {
  findProductById, findProductBySku, findProductsByTenant, createProduct, updateProduct,
  adjustStock, getMovements, getLowStockProducts,
  createTransfer, findTransferById, findTransfersByTenant, updateTransferStatus,
};
