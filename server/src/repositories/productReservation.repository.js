'use strict';

const db = require('../config/database');
const { generateId } = require('../utils/crypto');
const { PRODUCT_RESERVATION_STATUS } = require('../config/constants');
const { availableFromOnHand } = require('../utils/productReservationMath');

async function findById(reservationId, tenantId, conn = null) {
  return db.queryOne(
    `SELECT r.*, p.name AS product_name, p.sku, p.unit_price
       FROM product_reservations r
       JOIN products p ON p.product_id = r.product_id
      WHERE r.reservation_id = ? AND r.tenant_id = ?`,
    [reservationId, tenantId],
    conn,
  );
}

async function reservedQuantity(tenantId, productId, conn = null) {
  const row = await db.queryOne(
    `SELECT COALESCE(SUM(quantity), 0) AS reserved
       FROM product_reservations
      WHERE tenant_id = ? AND product_id = ? AND status = ? AND expires_at > NOW()`,
    [tenantId, productId, PRODUCT_RESERVATION_STATUS.ACTIVE],
    conn,
  );
  return Number(row?.reserved || 0);
}

async function onHandQuantity(tenantId, productId, conn = null) {
  const row = await db.queryOne(
    `SELECT COALESCE(quantity, 0) AS quantity
       FROM inventory
      WHERE tenant_id = ? AND product_id = ?`,
    [tenantId, productId],
    conn,
  );
  return Number(row?.quantity || 0);
}

async function availableQuantity(tenantId, productId, conn = null) {
  const onHand = await onHandQuantity(tenantId, productId, conn);
  const reserved = await reservedQuantity(tenantId, productId, conn);
  return availableFromOnHand(onHand, reserved);
}

async function reservedByProducts(tenantId, productIds, conn = null) {
  if (!productIds.length) return {};
  const placeholders = productIds.map(() => '?').join(',');
  const rows = await db.query(
    `SELECT product_id, COALESCE(SUM(quantity), 0) AS reserved
       FROM product_reservations
      WHERE tenant_id = ? AND status = ? AND expires_at > NOW()
        AND product_id IN (${placeholders})
      GROUP BY product_id`,
    [tenantId, PRODUCT_RESERVATION_STATUS.ACTIVE, ...productIds],
    conn,
  );
  return Object.fromEntries(rows.map((row) => [row.product_id, Number(row.reserved)]));
}

async function create({
  tenantId, productId, branchId = null, tenantCustomerId = null, conversationId = null,
  quantity, expiresAt,
}, conn = null) {
  const reservationId = generateId();
  await db.query(
    `INSERT INTO product_reservations
       (reservation_id, tenant_id, product_id, branch_id, tenant_customer_id,
        conversation_id, quantity, status, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      reservationId, tenantId, productId, branchId, tenantCustomerId,
      conversationId, quantity, PRODUCT_RESERVATION_STATUS.ACTIVE, expiresAt,
    ],
    conn,
  );
  return reservationId;
}

async function expireDue() {
  const result = await db.query(
    `UPDATE product_reservations
        SET status = ?, updated_at = NOW()
      WHERE status = ? AND expires_at <= NOW()`,
    [PRODUCT_RESERVATION_STATUS.EXPIRED, PRODUCT_RESERVATION_STATUS.ACTIVE],
  );
  return result?.affectedRows || 0;
}

module.exports = {
  findById,
  reservedQuantity,
  onHandQuantity,
  availableQuantity,
  reservedByProducts,
  create,
  expireDue,
};
