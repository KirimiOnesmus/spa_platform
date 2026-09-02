'use strict';

const db = require('../config/database');
const { enqueueWrite } = require('../utils/dualWrite');
const { generateId } = require('../utils/crypto');

async function create({ tenantId, paymentId, holdId, appointmentId, reason, notes }, conn = null) {
  const existing = await db.queryOne(
    'SELECT exception_id FROM payment_exceptions WHERE payment_id = ?',
    [paymentId],
    conn,
  );
  if (existing) return existing.exception_id;

  const exceptionId = generateId();
  await db.query(
    `INSERT INTO payment_exceptions
       (exception_id, tenant_id, payment_id, hold_id, appointment_id, reason, status, notes)
     VALUES (?, ?, ?, ?, ?, ?, 'open', ?)`,
    [exceptionId, tenantId, paymentId, holdId ?? null, appointmentId ?? null, reason, notes ?? null],
    conn,
  );
  enqueueWrite({
    collection: 'payment_exceptions',
    operation: 'INSERT',
    payload: { exception_id: exceptionId, tenant_id: tenantId, payment_id: paymentId, reason },
    primaryKey: exceptionId,
    tenantId,
  });
  return exceptionId;
}

async function findByTenant(tenantId, { status, page = 1, limit = 50 } = {}, conn = null) {
  const offset = (page - 1) * limit;
  const conditions = ['e.tenant_id = ?'];
  const params = [tenantId];
  if (status) {
    conditions.push('e.status = ?');
    params.push(status);
  }
  return db.query(
    `SELECT e.*, p.amount, p.currency, p.status AS payment_status, p.gateway_ref, p.payer_phone,
            h.scheduled_date, h.scheduled_time, h.staff_id, u.name AS staff_name, s.name AS service_name,
            b.name AS branch_name
       FROM payment_exceptions e
       JOIN payments p ON p.payment_id = e.payment_id
       LEFT JOIN booking_holds h ON h.hold_id = e.hold_id
       LEFT JOIN users u ON u.user_id = h.staff_id
       LEFT JOIN services s ON s.service_id = h.service_id
       LEFT JOIN branches b ON b.branch_id = h.branch_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY e.created_at DESC
      LIMIT ? OFFSET ?`,
    [...params, limit, offset],
    conn,
  );
}

async function findById(exceptionId, tenantId, conn = null) {
  return db.queryOne(
    `SELECT * FROM payment_exceptions WHERE exception_id = ? AND tenant_id = ?`,
    [exceptionId, tenantId],
    conn,
  );
}

async function resolve(exceptionId, tenantId, { status, notes, resolvedBy }, conn = null) {
  await db.query(
    `UPDATE payment_exceptions
        SET status = ?, notes = COALESCE(?, notes), resolved_by = ?, resolved_at = NOW(), updated_at = NOW()
      WHERE exception_id = ? AND tenant_id = ?`,
    [status, notes ?? null, resolvedBy ?? null, exceptionId, tenantId],
    conn,
  );
  enqueueWrite({
    collection: 'payment_exceptions',
    operation: 'UPDATE',
    payload: { exception_id: exceptionId, tenant_id: tenantId, status },
    primaryKey: exceptionId,
    tenantId,
  });
}

module.exports = { create, findByTenant, findById, resolve };
