'use strict';

const db               = require('../config/database');
const { enqueueWrite } = require('../utils/dualWrite');
const { generateId }   = require('../utils/crypto');


async function findProductById(productId) {
  const product = await db.queryOne(
    `SELECT p.*, pc.name AS category_name,
            promo.discount_value AS promotion_percent,
            CASE WHEN promo.discount_value IS NULL THEN p.unit_price ELSE ROUND(p.unit_price * (100 - promo.discount_value) / 100.0, 2) END AS current_price,
            i.quantity, i.low_stock_threshold
       FROM products p
       LEFT JOIN product_categories pc ON pc.category_id = p.category_id
       LEFT JOIN LATERAL (
         SELECT pr.discount_value FROM promotions pr
          WHERE pr.tenant_id = p.tenant_id AND pr.is_active = 1 AND pr.discount_type = 'percentage'
            AND pr.applies_to IN ('all','products') AND pr.branch_id IS NULL
            AND pr.valid_from <= CURRENT_TIMESTAMP AND pr.valid_to >= CURRENT_TIMESTAMP
            AND (NOT EXISTS (SELECT 1 FROM promotion_product_rules x WHERE x.promotion_id = pr.promotion_id)
                 OR EXISTS (SELECT 1 FROM promotion_product_rules x WHERE x.promotion_id = pr.promotion_id AND x.product_id = p.product_id))
          ORDER BY pr.discount_value DESC LIMIT 1
       ) promo ON (1 = 1)
       LEFT JOIN inventory i           ON i.product_id   = p.product_id
                                      AND i.tenant_id    = p.tenant_id
      WHERE p.product_id = ?`,
    [productId],
  );
  if (!product) return null;
  const [images, stocks] = await Promise.all([
    db.query('SELECT image_id, image_url, display_order FROM product_images WHERE product_id = ? AND tenant_id = ? ORDER BY display_order', [productId, product.tenant_id]),
    db.query(`SELECT bi.branch_inventory_id, bi.branch_id, b.name AS branch_name, bi.quantity, bi.low_stock_threshold
      FROM branch_inventory bi LEFT JOIN branches b ON b.branch_id = bi.branch_id
      WHERE bi.product_id = ? AND bi.tenant_id = ? ORDER BY b.name NULLS FIRST`, [productId, product.tenant_id]),
  ]);
  return { ...product, images: images.map((image) => image.image_url), stockByBranch: stocks };
}

async function listProductCategories(tenantId) {
  return db.query(`SELECT category_id, name, description, display_order
    FROM product_categories WHERE tenant_id = ? AND is_active = 1 ORDER BY display_order, name`, [tenantId]);
}

async function createProductCategory(tenantId, { name, description, displayOrder = 0 }) {
  const categoryId = generateId();
  await db.query(`INSERT INTO product_categories (category_id, tenant_id, name, description, display_order)
    VALUES (?, ?, ?, ?, ?)`, [categoryId, tenantId, name, description ?? null, displayOrder]);
  return categoryId;
}

async function findProductCategoryById(categoryId, tenantId) {
  return db.queryOne('SELECT category_id FROM product_categories WHERE category_id = ? AND tenant_id = ? AND is_active = 1', [categoryId, tenantId]);
}

async function findProductsByTenant(tenantId, { categoryId, branchId, stockStatus, sku, search, activeOnly = true, page = 1, limit = 20 } = {}) {
  const offset     = (page - 1) * limit;
  const conditions = ['p.tenant_id = ?'];
  const params     = [tenantId];

  if (activeOnly)  { conditions.push('p.is_active = 1'); }
  if (categoryId)  { conditions.push('p.category_id = ?'); params.push(categoryId); }
  const quantityExpr = branchId ? 'COALESCE(bi.quantity, 0)' : 'COALESCE(i.quantity, 0)';
  if (stockStatus === 'in_stock') conditions.push(`${quantityExpr} > 0`);
  if (stockStatus === 'out_of_stock') conditions.push(`${quantityExpr} <= 0`);
  if (stockStatus === 'low_stock') conditions.push(`${quantityExpr} > 0 AND ${quantityExpr} <= COALESCE(${branchId ? 'bi.low_stock_threshold' : 'i.low_stock_threshold'}, 10)`);
  if (sku) { conditions.push('LOWER(p.sku) = LOWER(?)'); params.push(sku); }
  if (search) { conditions.push('(p.name ILIKE ? OR COALESCE(p.sku, \'\') ILIKE ?)'); params.push(`%${search}%`, `%${search}%`); }

  const where = `WHERE ${conditions.join(' AND ')}`;

  const stockJoin = branchId
    ? 'LEFT JOIN branch_inventory bi ON bi.product_id = p.product_id AND bi.tenant_id = p.tenant_id AND bi.branch_id = ?'
    : '';
  const [rows, [{ total }], [summary = {}]] = await Promise.all([
    db.query(
      `SELECT p.product_id, p.tenant_id, p.category_id, p.name, p.sku,
              p.description, p.image_url, p.unit_price, p.is_serialized, p.is_active,
              pc.name AS category_name,
              promo.discount_value AS promotion_percent,
              CASE WHEN promo.discount_value IS NULL THEN p.unit_price ELSE ROUND(p.unit_price * (100 - promo.discount_value) / 100.0, 2) END AS current_price,
              ${quantityExpr}                    AS quantity,
              COALESCE(${branchId ? 'bi.low_stock_threshold' : 'i.low_stock_threshold'}, 10) AS low_stock_threshold
         FROM products p
         LEFT JOIN product_categories pc ON pc.category_id = p.category_id
         LEFT JOIN LATERAL (
           SELECT pr.discount_value FROM promotions pr
            WHERE pr.tenant_id = p.tenant_id AND pr.is_active = 1 AND pr.discount_type = 'percentage'
              AND pr.applies_to IN ('all','products') AND pr.branch_id IS NULL
              AND pr.valid_from <= CURRENT_TIMESTAMP AND pr.valid_to >= CURRENT_TIMESTAMP
              AND (NOT EXISTS (SELECT 1 FROM promotion_product_rules x WHERE x.promotion_id = pr.promotion_id)
                   OR EXISTS (SELECT 1 FROM promotion_product_rules x WHERE x.promotion_id = pr.promotion_id AND x.product_id = p.product_id))
            ORDER BY pr.discount_value DESC LIMIT 1
         ) promo ON (1 = 1)
         LEFT JOIN inventory i           ON i.product_id   = p.product_id
                                        AND i.tenant_id    = p.tenant_id
         ${stockJoin}
         ${where}
        ORDER BY p.name ASC
        LIMIT ? OFFSET ?`,
      [...(branchId ? [branchId] : []), ...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*) AS total FROM products p LEFT JOIN inventory i ON i.product_id = p.product_id AND i.tenant_id = p.tenant_id ${stockJoin} ${where}`, [...(branchId ? [branchId] : []), ...params]),
    db.query(`SELECT COUNT(*) FILTER (WHERE ${quantityExpr} > 0 AND ${quantityExpr} <= COALESCE(${branchId ? 'bi.low_stock_threshold' : 'i.low_stock_threshold'}, 10)) AS low_stock
      FROM products p LEFT JOIN inventory i ON i.product_id = p.product_id AND i.tenant_id = p.tenant_id ${stockJoin} ${where}`, [...(branchId ? [branchId] : []), ...params]),
  ]);

  return { rows, total, summary: { lowStock: Number(summary.low_stock ?? 0) } };
}

async function createProduct({ tenantId, categoryId, name, sku, description, unitPrice, isSerialized, imageUrls = [], initialQuantity = 0, branchId, createdBy }) {
  const productId = generateId();
  const images = imageUrls.slice(0, 5);
  const payload   = {
    product_id:   productId,
    tenant_id:    tenantId,
    category_id:  categoryId   ?? null,
    name,
    sku:          sku          ?? null,
    description:  description  ?? null,
    image_url:    images[0] ?? null,
    unit_price:   unitPrice    ?? 0,
    is_serialized: isSerialized ? 1 : 0,
    is_active:    1,
  };

  await db.withTransaction(async (conn) => {
  await db.query(
    `INSERT INTO products
       (product_id, tenant_id, category_id, name, sku, description, image_url, unit_price, is_serialized, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [payload.product_id, payload.tenant_id, payload.category_id, payload.name,
     payload.sku, payload.description, payload.image_url, payload.unit_price, payload.is_serialized, payload.is_active], conn,
  );
  const inventoryId = generateId();
  await db.query(
    `INSERT INTO inventory (inventory_id, tenant_id, product_id, quantity, low_stock_threshold)
     VALUES (?, ?, ?, ?, 10)`,
    [inventoryId, tenantId, productId, initialQuantity], conn,
  );
  for (const [displayOrder, imageUrl] of images.entries()) {
    await db.query(`INSERT INTO product_images (image_id, tenant_id, product_id, image_url, display_order) VALUES (?, ?, ?, ?, ?)`,
      [generateId(), tenantId, productId, imageUrl, displayOrder], conn);
  }
  const branchInventoryId = generateId();
  await db.query(`INSERT INTO branch_inventory (branch_inventory_id, tenant_id, branch_id, product_id, quantity, low_stock_threshold)
    VALUES (?, ?, ?, ?, ?, 10)`, [branchInventoryId, tenantId, branchId ?? null, productId, initialQuantity], conn);
  if (initialQuantity > 0) {
    const movementId = generateId();
    await db.query(`INSERT INTO stock_movements (movement_id, tenant_id, product_id, branch_id, movement_type, quantity,
      quantity_before, quantity_after, reference_type, reference_id, notes, created_by)
      VALUES (?, ?, ?, ?, 'purchase', ?, 0, ?, 'product', ?, 'Opening stock', ?)`,
      [movementId, tenantId, productId, branchId ?? null, initialQuantity, initialQuantity, productId, createdBy ?? null], conn);
    if (initialQuantity <= 10) await createLowStockAlerts(conn, tenantId, branchId ?? null, productId, initialQuantity, 10);
  }
  });

  enqueueWrite({ collection: 'products', operation: 'INSERT', payload, primaryKey: productId, tenantId });
  enqueueWrite({ collection: 'inventory', operation: 'INSERT', payload: { inventory_id: inventoryId, tenant_id: tenantId, product_id: productId, quantity: initialQuantity }, primaryKey: inventoryId, tenantId });

  return productId;
}

async function updateProduct(productId, tenantId, fields) {
  const imageUrls = fields.image_urls;
  delete fields.image_urls;
  if (imageUrls !== undefined) {
    await db.withTransaction(async (conn) => {
      await db.query('DELETE FROM product_images WHERE tenant_id = ? AND product_id = ?', [tenantId, productId], conn);
      for (const [displayOrder, imageUrl] of imageUrls.slice(0, 5).entries()) {
        await db.query('INSERT INTO product_images (image_id, tenant_id, product_id, image_url, display_order) VALUES (?, ?, ?, ?, ?)',
          [generateId(), tenantId, productId, imageUrl, displayOrder], conn);
      }
      fields.image_url = imageUrls[0] ?? null;
    });
  }
  const allowed = ['name', 'sku', 'description', 'image_url', 'unit_price', 'category_id', 'is_active'];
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
      'SELECT inventory_id, quantity, low_stock_threshold FROM inventory WHERE tenant_id = ? AND product_id = ? FOR UPDATE',
      [tenantId, productId],
      conn,
    );

    if (!inv) throw Object.assign(new Error('Inventory record not found'), { statusCode: 404 });

    await db.query(`INSERT INTO branch_inventory (branch_inventory_id, tenant_id, branch_id, product_id, quantity, low_stock_threshold)
      VALUES (?, ?, ?, ?, 0, 10) ON CONFLICT DO NOTHING`, [generateId(), tenantId, branchId ?? null, productId], conn);
    const branchInventory = await db.queryOne(`SELECT branch_inventory_id, quantity, low_stock_threshold FROM branch_inventory
      WHERE tenant_id = ? AND product_id = ? AND branch_id IS NOT DISTINCT FROM ? FOR UPDATE`, [tenantId, productId, branchId ?? null], conn);
    const branchBefore = Number(branchInventory.quantity);
    const branchAfter = branchBefore + quantity;
    if (branchAfter < 0) {
      throw Object.assign(new Error(`Insufficient stock at this branch. Available: ${branchBefore}, requested: ${Math.abs(quantity)}`), { statusCode: 409 });
    }
    const quantityBefore = Number(inv.quantity);
    const quantityAfter = quantityBefore + quantity;

    if (quantityAfter < 0) {
      throw Object.assign(
        new Error(`Insufficient stock. Available: ${quantityBefore}, requested: ${Math.abs(quantity)}`),
        { statusCode: 409 },
      );
    }


    await db.query(
      'UPDATE inventory SET quantity = ?, updated_at = NOW() WHERE inventory_id = ?',
      [quantityAfter, inv.inventory_id],
      conn,
    );
    await db.query('UPDATE branch_inventory SET quantity = ?, updated_at = NOW() WHERE branch_inventory_id = ?', [branchAfter, branchInventory.branch_inventory_id], conn);


    const movementId = generateId();
    await db.query(
      `INSERT INTO stock_movements
         (movement_id, tenant_id, product_id, branch_id, movement_type,
          quantity, quantity_before, quantity_after, reference_type, reference_id, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [movementId, tenantId, productId, branchId ?? null, movementType,
       quantity, branchBefore, branchAfter,
       referenceType ?? null, referenceId ?? null, notes ?? null, createdBy ?? null],
      conn,
    );

    enqueueWrite({ collection: 'inventory', operation: 'UPDATE', payload: { tenant_id: tenantId, product_id: productId, quantity: quantityAfter }, primaryKey: inv.inventory_id, tenantId });
    enqueueWrite({ collection: 'stock_movements', operation: 'INSERT', payload: { movement_id: movementId, tenant_id: tenantId, product_id: productId, movement_type: movementType, quantity, quantity_before: branchBefore, quantity_after: branchAfter }, primaryKey: movementId, tenantId });

    if (branchBefore > Number(branchInventory.low_stock_threshold) && branchAfter <= Number(branchInventory.low_stock_threshold)) {
      await createLowStockAlerts(conn, tenantId, branchId ?? null, productId, quantityAfter, Number(branchInventory.low_stock_threshold));
    }

    return { movementId, quantityBefore, quantityAfter, branchQuantityBefore: branchBefore, branchQuantityAfter: branchAfter };
  });
}

async function createLowStockAlerts(conn, tenantId, branchId, productId, quantity, threshold) {
  const [product, recipients] = await Promise.all([
    db.queryOne('SELECT name, sku FROM products WHERE product_id = ? AND tenant_id = ?', [productId, tenantId], conn),
    db.query(`SELECT DISTINCT u.user_id FROM users u
      LEFT JOIN user_branch_assignments uba ON uba.user_id = u.user_id AND uba.tenant_id = u.tenant_id
      WHERE u.tenant_id = ? AND u.status = 'active'
        AND (u.role = 'owner' OR (u.role IN ('manager','dispatch_officer') AND (?::text IS NULL OR uba.branch_id = ?)))`,
      [tenantId, branchId, branchId], conn),
  ]);
  if (!product) return;
  const branch = branchId ? await db.queryOne('SELECT name FROM branches WHERE branch_id = ? AND tenant_id = ?', [branchId, tenantId], conn) : null;
  for (const recipient of recipients) {
    await db.query(`INSERT INTO inbox_messages (message_id, tenant_id, audience, recipient_user_id, title, body, link)
      VALUES (?, ?, 'user', ?, ?, ?, '/app/transfers')`,
      [generateId(), tenantId, recipient.user_id, 'Low stock alert',
        `${product.name}${branch?.name ? ` at ${branch.name}` : ''} is down to ${quantity} in stock (alert threshold: ${threshold}).`], conn);
  }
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



async function getLowStockProducts(tenantId, branchIds = null) {
  const branchFilter = Array.isArray(branchIds)
    ? (branchIds.length ? `AND bi.branch_id IN (${branchIds.map(() => '?').join(',')})` : 'AND 1 = 0')
    : '';
  return db.query(
    `SELECT p.product_id, p.name, p.sku, bi.quantity, bi.low_stock_threshold,
            bi.branch_id, b.name AS branch_name
       FROM branch_inventory bi
       JOIN products p ON p.product_id = bi.product_id
       LEFT JOIN branches b ON b.branch_id = bi.branch_id
      WHERE bi.tenant_id = ?
        AND p.is_active = 1
        AND bi.quantity <= bi.low_stock_threshold
        ${branchFilter}
      ORDER BY bi.quantity ASC`,
    [tenantId, ...(Array.isArray(branchIds) ? branchIds : [])],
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

async function findTransfersByTenant(tenantId, { status, branchIds, search, page = 1, limit = 20 } = {}) {
  const offset     = (page - 1) * limit;
  const conditions = ['st.tenant_id = ?'];
  const params     = [tenantId];
  if (status) { conditions.push('st.status = ?'); params.push(status); }
  if (search) {
    conditions.push(`(CAST(st.transfer_id AS TEXT) ILIKE ? OR st.status ILIKE ? OR COALESCE(st.notes, '') ILIKE ? OR EXISTS (
      SELECT 1 FROM stock_transfer_items si JOIN products sp ON sp.product_id = si.product_id
       WHERE si.transfer_id = st.transfer_id AND (sp.name ILIKE ? OR COALESCE(sp.sku, '') ILIKE ?)
    ) OR EXISTS (SELECT 1 FROM branches sb WHERE sb.branch_id IN (st.from_branch_id, st.to_branch_id) AND sb.name ILIKE ?))`);
    const term = `%${search}%`;
    params.push(term, term, term, term, term, term);
  }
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
  const chartConditions = [...conditions, "st.created_at >= (((NOW() AT TIME ZONE 'Africa/Nairobi')::date - INTERVAL '6 days') AT TIME ZONE 'Africa/Nairobi')"];

  const [rows, [{ total }], [statusSummary = {}], dailyCounts] = await Promise.all([
    db.query(
      `SELECT st.transfer_id, st.from_branch_id, st.to_branch_id, st.status, st.notes, st.created_at, st.dispatched_at, st.received_at,
              fb.name AS from_branch_name, tb.name AS to_branch_name,
              (SELECT COALESCE(SUM(quantity_sent), 0) FROM stock_transfer_items sti WHERE sti.transfer_id = st.transfer_id) AS item_count,
              (SELECT COUNT(*) FROM stock_transfer_items sti WHERE sti.transfer_id = st.transfer_id) AS line_count,
              (SELECT string_agg(p.name || ' × ' || sti.quantity_sent::text, ', ' ORDER BY p.name)
                 FROM stock_transfer_items sti JOIN products p ON p.product_id = sti.product_id
                WHERE sti.transfer_id = st.transfer_id) AS item_summary
         FROM stock_transfers st
         LEFT JOIN branches fb ON fb.branch_id = st.from_branch_id
         JOIN  branches tb     ON tb.branch_id  = st.to_branch_id
         ${where}
        ORDER BY st.created_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*) AS total FROM stock_transfers st ${where}`, params),
    db.query(`SELECT
        COUNT(*) FILTER (WHERE st.status = 'draft') AS pending_dispatch,
        COUNT(*) FILTER (WHERE st.status = 'dispatched') AS in_transit,
        COUNT(*) FILTER (WHERE st.status IN ('received','closed')) AS completed,
        COUNT(*) FILTER (WHERE (st.created_at AT TIME ZONE 'Africa/Nairobi')::date = (NOW() AT TIME ZONE 'Africa/Nairobi')::date) AS created_today
      FROM stock_transfers st ${where}`, params),
    db.query(`SELECT (st.created_at AT TIME ZONE 'Africa/Nairobi')::date::text AS transfer_date, COUNT(*)::int AS count
      FROM stock_transfers st WHERE ${chartConditions.join(' AND ')}
      GROUP BY (st.created_at AT TIME ZONE 'Africa/Nairobi')::date ORDER BY transfer_date ASC`, params),
  ]);

  return { rows, total, summary: {
    pendingDispatch: Number(statusSummary.pending_dispatch || 0),
    inTransit: Number(statusSummary.in_transit || 0),
    completed: Number(statusSummary.completed || 0),
    createdToday: Number(statusSummary.created_today || 0),
    dailyCounts,
  } };
}

async function processTransferScan(transferId, tenantId, { status, userId, receivedItems = [] }) {
  const nextStatus = await db.withTransaction(async (conn) => {
    const transfer = await db.queryOne(
      'SELECT * FROM stock_transfers WHERE transfer_id = ? AND tenant_id = ? FOR UPDATE',
      [transferId, tenantId], conn,
    );
    if (!transfer) throw Object.assign(new Error('Transfer not found'), { statusCode: 404 });
    const expectedStatus = status === 'dispatched' ? 'draft' : 'dispatched';
    if (transfer.status !== expectedStatus) {
      throw Object.assign(new Error(`Transfer must be ${expectedStatus} before it can be ${status}`), { statusCode: 409 });
    }

    const lines = await db.query(
      `SELECT sti.item_id, sti.product_id, sti.quantity_sent, p.name AS product_name
         FROM stock_transfer_items sti JOIN products p ON p.product_id = sti.product_id
        WHERE sti.transfer_id = ? ORDER BY sti.item_id`, [transferId], conn,
    );

    for (const line of lines) {
      const quantity = status === 'dispatched'
        ? -Number(line.quantity_sent)
        : Number(receivedItems.find((item) => item.itemId === line.item_id)?.quantityReceived || 0);
      if (!quantity) {
        if (status === 'received') {
          await db.query('UPDATE stock_transfer_items SET quantity_received = 0 WHERE item_id = ?', [line.item_id], conn);
        }
        continue;
      }
      const branchId = status === 'dispatched' ? transfer.from_branch_id : transfer.to_branch_id;
      await db.query(`INSERT INTO branch_inventory (branch_inventory_id, tenant_id, branch_id, product_id, quantity, low_stock_threshold)
        VALUES (?, ?, ?, ?, 0, 10) ON CONFLICT DO NOTHING`, [generateId(), tenantId, branchId, line.product_id], conn);
      const branchInventory = await db.queryOne(`SELECT branch_inventory_id, quantity, low_stock_threshold FROM branch_inventory
        WHERE tenant_id = ? AND product_id = ? AND branch_id = ? FOR UPDATE`, [tenantId, line.product_id, branchId], conn);
      const inventory = await db.queryOne(
        'SELECT inventory_id, quantity FROM inventory WHERE tenant_id = ? AND product_id = ? FOR UPDATE',
        [tenantId, line.product_id], conn,
      );
      if (!inventory) throw Object.assign(new Error(`Inventory record not found for ${line.product_name}`), { statusCode: 404 });
      const before = Number(branchInventory.quantity);
      const after = before + quantity;
      if (after < 0) {
        throw Object.assign(new Error(`Insufficient stock for ${line.product_name} at the source branch. Available: ${before}, requested: ${Math.abs(quantity)}`), { statusCode: 409 });
      }
      const totalAfter = Number(inventory.quantity) + quantity;
      if (totalAfter < 0) throw Object.assign(new Error(`Insufficient tenant stock for ${line.product_name}`), { statusCode: 409 });
      await db.query('UPDATE inventory SET quantity = ?, updated_at = NOW() WHERE inventory_id = ?', [totalAfter, inventory.inventory_id], conn);
      await db.query('UPDATE branch_inventory SET quantity = ?, updated_at = NOW() WHERE branch_inventory_id = ?', [after, branchInventory.branch_inventory_id], conn);
      const movementId = generateId();
      await db.query(
        `INSERT INTO stock_movements
           (movement_id, tenant_id, product_id, branch_id, movement_type, quantity,
            quantity_before, quantity_after, reference_type, reference_id, notes, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'stock_transfer', ?, ?, ?)`,
        [movementId, tenantId, line.product_id,
          branchId,
          status === 'dispatched' ? 'transfer_out' : 'transfer_in', quantity,
          before, after, transferId,
          status === 'dispatched' ? 'Scanned and dispatched stock transfer' : 'Independently scanned receipt', userId], conn,
      );
      enqueueWrite({ collection: 'inventory', operation: 'UPDATE', payload: { tenant_id: tenantId, product_id: line.product_id, quantity: totalAfter }, primaryKey: inventory.inventory_id, tenantId });
      enqueueWrite({ collection: 'stock_movements', operation: 'INSERT', payload: { movement_id: movementId, tenant_id: tenantId, product_id: line.product_id, movement_type: status === 'dispatched' ? 'transfer_out' : 'transfer_in', quantity, quantity_before: before, quantity_after: after }, primaryKey: movementId, tenantId });
      if (status === 'received') {
        await db.query('UPDATE stock_transfer_items SET quantity_received = ? WHERE item_id = ?', [quantity, line.item_id], conn);
      } else if (before > Number(branchInventory.low_stock_threshold) && after <= Number(branchInventory.low_stock_threshold)) {
        await createLowStockAlerts(conn, tenantId, branchId, line.product_id, after, Number(branchInventory.low_stock_threshold));
      }
    }

    const fullyReceived = status === 'received' && lines.every((line) =>
      Number(receivedItems.find((item) => item.itemId === line.item_id)?.quantityReceived || 0) === Number(line.quantity_sent));
    const finalStatus = status === 'received' && !fullyReceived ? 'discrepancy_flagged' : status;
    const timestamp = new Date();
    if (status === 'dispatched') {
      await db.query('UPDATE stock_transfers SET status = ?, dispatched_at = ?, dispatched_by = ?, updated_at = NOW() WHERE transfer_id = ?', [finalStatus, timestamp, userId, transferId], conn);
    } else {
      await db.query('UPDATE stock_transfers SET status = ?, received_at = ?, received_by = ?, updated_at = NOW() WHERE transfer_id = ?', [finalStatus, timestamp, userId, transferId], conn);
    }
    if (finalStatus === 'discrepancy_flagged') {
      const shortfalls = lines
        .map((line) => ({
          name: line.product_name,
          sent: Number(line.quantity_sent),
          received: Number(receivedItems.find((item) => item.itemId === line.item_id)?.quantityReceived || 0),
        }))
        .filter((line) => line.received < line.sent)
        .map((line) => `${line.name}: ${line.sent - line.received} short`)
        .join('; ');
      await db.query(
        `INSERT INTO inbox_messages (message_id, tenant_id, sender_id, audience, title, body, link)
         VALUES (?, ?, ?, 'tenant', ?, ?, ?)`,
        [generateId(), tenantId, userId, 'Stock transfer discrepancy',
          `Transfer ${transferId.slice(0, 8)} was received with a shortfall. ${shortfalls}`,
          `/app/transfers/${transferId}`], conn,
      );
    }
    return finalStatus;
  });

  enqueueWrite({ collection: 'stock_transfers', operation: 'UPDATE', payload: { transfer_id: transferId, tenant_id: tenantId, status: nextStatus }, primaryKey: transferId, tenantId });
  return nextStatus;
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
  findProductById, findProductBySku, findProductsByTenant, listProductCategories, createProductCategory, findProductCategoryById, createProduct, updateProduct,
  adjustStock, getMovements, getLowStockProducts,
  createTransfer, findTransferById, findTransfersByTenant, processTransferScan,
};
