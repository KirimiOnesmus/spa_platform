'use strict';

const db               = require('../config/database');
const { enqueueWrite } = require('../utils/dualWrite');
const { generateId }   = require('../utils/crypto');
const { applyInFilter } = require('../utils/branchAccess');

async function findById(orderId, tenantId) {
  const order = await db.queryOne(
    `SELECT o.*,
            ci.name   AS customer_name,
            ci.phone  AS customer_phone,
            b.name    AS branch_name
       FROM orders o
       JOIN tenant_customers tc    ON tc.tenant_customer_id = o.tenant_customer_id
       JOIN customer_identities ci ON ci.customer_id        = tc.customer_id
       JOIN branches b             ON b.branch_id           = o.branch_id
      WHERE o.order_id = ? AND o.tenant_id = ?`,
    [orderId, tenantId],
  );

  if (!order) return null;

  const items = await db.query(
    `SELECT oi.item_id, oi.product_id, oi.quantity, oi.unit_price, oi.total_price,
            p.name AS product_name, p.sku
       FROM order_items oi
       JOIN products p ON p.product_id = oi.product_id
      WHERE oi.order_id = ?`,
    [orderId],
  );

  const history = await db.query(
    `SELECT h.history_id, h.previous_status, h.new_status, h.notes, h.created_at,
            u.name AS changed_by_name
       FROM order_status_history h
       LEFT JOIN users u ON u.user_id = h.changed_by
      WHERE h.order_id = ?
      ORDER BY h.created_at ASC`,
    [orderId],
  );

  const ratings = await db.query(
    `SELECT r.rating_id, r.rating_type, r.reference_id, r.score, r.comment,
            r.owner_response, r.published_as_testimonial, r.created_at
       FROM ratings r
      WHERE r.tenant_id = ? AND r.tenant_customer_id = ?
        AND (
          (r.rating_type = 'product' AND r.reference_id IN (SELECT product_id FROM order_items WHERE order_id = ?))
          OR r.reference_id = ?
        )
      ORDER BY r.created_at DESC`,
    [tenantId, order.tenant_customer_id, orderId, orderId],
  );

  return { ...order, items, history, ratings };
}

async function findRecentByCustomer(tenantId, tenantCustomerId, { page = 1, limit = 10 } = {}) {
  const offset = (page - 1) * limit;
  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT o.order_id, o.status, o.order_type, o.total_amount, o.amount_paid,
              o.created_at, b.name AS branch_name
         FROM orders o
         JOIN branches b ON b.branch_id = o.branch_id
        WHERE o.tenant_id = ? AND o.tenant_customer_id = ?
        ORDER BY o.created_at DESC
        LIMIT ? OFFSET ?`,
      [tenantId, tenantCustomerId, limit, offset],
    ),
    db.query(
      `SELECT COUNT(*) AS total FROM orders
        WHERE tenant_id = ? AND tenant_customer_id = ?`,
      [tenantId, tenantCustomerId],
    ),
  ]);
  return { rows, total };
}

async function findByTenant(tenantId, { branchId, branchIds, status, orderType, assignedDispatchId, page = 1, limit = 20 } = {}) {
  const offset     = (page - 1) * limit;
  const conditions = ['o.tenant_id = ?'];
  const params     = [tenantId];

  if (branchId) applyInFilter(conditions, params, 'o.branch_id', [branchId]);
  else applyInFilter(conditions, params, 'o.branch_id', branchIds);
  if (status)     { conditions.push('o.status     = ?'); params.push(status); }
  if (orderType)  { conditions.push('o.order_type = ?'); params.push(orderType); }
  if (assignedDispatchId) { conditions.push('o.assigned_dispatch_id = ?'); params.push(assignedDispatchId); }

  const where = `WHERE ${conditions.join(' AND ')}`;

  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT o.order_id, o.branch_id, o.status, o.order_type,
              o.subtotal, o.discount_amount, o.total_amount, o.amount_paid,
              o.created_at, o.assigned_dispatch_id, o.released_at,
              o.pickup_verified_at, o.courier_name,
              ci.name  AS customer_name,
              ci.phone AS customer_phone,
              b.name   AS branch_name
         FROM orders o
         JOIN tenant_customers tc    ON tc.tenant_customer_id = o.tenant_customer_id
         JOIN customer_identities ci ON ci.customer_id        = tc.customer_id
         JOIN branches b             ON b.branch_id           = o.branch_id
         ${where}
        ORDER BY o.created_at DESC
        LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*) AS total FROM orders o ${where}`, params),
  ]);

  return { rows, total };
}

async function create({ tenantId, branchId, tenantCustomerId, orderType, items,
                        discountAmount, deliveryAddress, notes, createdBy }) {
  return db.withTransaction(async (conn) => {
    const orderId = generateId();

    // Calculate totals from items
    let subtotal = 0;
    const resolvedItems = items.map((item) => {
      const totalPrice = parseFloat((item.unitPrice * item.quantity).toFixed(2));
      subtotal += totalPrice;
      return { ...item, totalPrice };
    });

    const discount     = discountAmount ?? 0;
    const totalAmount  = parseFloat((subtotal - discount).toFixed(2));

    const payload = {
      order_id:          orderId,
      tenant_id:         tenantId,
      branch_id:         branchId,
      tenant_customer_id: tenantCustomerId,
      status:            'pending_payment',
      order_type:        orderType       ?? 'retail',
      subtotal,
      discount_amount:   discount,
      total_amount:      totalAmount,
      amount_paid:       0,
      delivery_address:  deliveryAddress ?? null,
      notes:             notes           ?? null,
      created_by:        createdBy       ?? null,
    };

    await db.query(
      `INSERT INTO orders
         (order_id, tenant_id, branch_id, tenant_customer_id, status, order_type,
          subtotal, discount_amount, total_amount, amount_paid,
          delivery_address, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [payload.order_id, payload.tenant_id, payload.branch_id, payload.tenant_customer_id,
       payload.status, payload.order_type, payload.subtotal, payload.discount_amount,
       payload.total_amount, payload.amount_paid, payload.delivery_address, payload.notes, payload.created_by],
      conn,
    );

    for (const item of resolvedItems) {
      await db.query(
        `INSERT INTO order_items (item_id, order_id, product_id, quantity, unit_price, total_price)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [generateId(), orderId, item.productId, item.quantity, item.unitPrice, item.totalPrice],
        conn,
      );
    }

    enqueueWrite({ collection: 'orders', operation: 'INSERT', payload, primaryKey: orderId, tenantId });
    return { orderId, totalAmount, subtotal, discount };
  });
}

async function updateStatus(orderId, tenantId, { status, userId, reason, previousStatus }) {
  const extra = {};
  if (status === 'out_for_delivery') { extra.dispatched_at = new Date(); extra.dispatched_by = userId; }
  if (status === 'completed')        { extra.completed_at  = new Date(); }
  if (status === 'cancelled')        { extra.cancelled_at  = new Date(); extra.cancellation_reason = reason; }
  if (status === 'returned')         { extra.cancelled_at  = extra.cancelled_at || new Date(); }

  const setClauses = ['status = ?', 'updated_at = NOW()'];
  const setValues  = [status];
  for (const [k, v] of Object.entries(extra)) { setClauses.push(`${k} = ?`); setValues.push(v); }

  await db.query(
    `UPDATE orders SET ${setClauses.join(', ')} WHERE order_id = ? AND tenant_id = ?`,
    [...setValues, orderId, tenantId],
  );

  await db.query(
    `INSERT INTO order_status_history (history_id, order_id, previous_status, new_status, changed_by, notes)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [generateId(), orderId, previousStatus ?? null, status, userId ?? null, reason ?? null],
  );

  enqueueWrite({ collection: 'orders', operation: 'UPDATE', payload: { order_id: orderId, tenant_id: tenantId, status }, primaryKey: orderId, tenantId });
}

async function updateAmountPaid(orderId, tenantId, amountPaid, conn = null) {
  await db.query(
    `UPDATE orders SET amount_paid = amount_paid + ?, updated_at = NOW()
      WHERE order_id = ? AND tenant_id = ?`,
    [amountPaid, orderId, tenantId],
    conn,
  );
}

async function updateFulfillment(orderId, tenantId, fields) {
  const allowed = [
    'assigned_dispatch_id', 'released_at', 'pickup_verified_at',
    'courier_name', 'courier_notes', 'dispatched_at', 'dispatched_by',
  ];
  const updates = Object.entries(fields).filter(([k]) => allowed.includes(k));
  if (!updates.length) return false;
  await db.query(
    `UPDATE orders SET ${updates.map(([k]) => `${k} = ?`).join(', ')}, updated_at = NOW()
      WHERE order_id = ? AND tenant_id = ?`,
    [...updates.map(([, v]) => v), orderId, tenantId],
  );
  enqueueWrite({
    collection: 'orders',
    operation: 'UPDATE',
    payload: { order_id: orderId, tenant_id: tenantId, ...fields },
    primaryKey: orderId,
    tenantId,
  });
  return true;
}

module.exports = { findById, findByTenant, findRecentByCustomer, create, updateStatus, updateAmountPaid, updateFulfillment };
