'use strict';

const db               = require('../config/database');
const { enqueueWrite } = require('../utils/dualWrite');
const { generateId }   = require('../utils/crypto');
const { BOOKING_HOLD_STATUS, LIMITS } = require('../config/constants');
const aiConfig = require('../config/ai');

function liveWindowMinutes() {
  return Math.max(LIMITS.BOOKING_HOLD_MINUTES, Number(aiConfig.draftExpiryMinutes) || 0);
}

async function findById(holdId, tenantId, conn = null) {
  return db.queryOne(
    `SELECT h.*, s.name AS service_name, u.name AS staff_name, b.name AS branch_name
       FROM booking_holds h
       JOIN services s ON s.service_id = h.service_id
       JOIN users u ON u.user_id = h.staff_id
       JOIN branches b ON b.branch_id = h.branch_id
      WHERE h.hold_id = ? AND h.tenant_id = ?`,
    [holdId, tenantId],
    conn,
  );
}

async function findLiveById(holdId, tenantId, conn = null) {
  return db.queryOne(
    `SELECT h.*, s.name AS service_name, u.name AS staff_name, b.name AS branch_name
       FROM booking_holds h
       JOIN services s ON s.service_id = h.service_id
       JOIN users u ON u.user_id = h.staff_id
       JOIN branches b ON b.branch_id = h.branch_id
      WHERE h.hold_id = ? AND h.tenant_id = ?
        AND h.status = ? AND h.expires_at > NOW()
        AND h.created_at > DATE_SUB(NOW(), INTERVAL ? MINUTE)`,
    [holdId, tenantId, BOOKING_HOLD_STATUS.ACTIVE, liveWindowMinutes()],
    conn,
  );
}

async function listActiveByTenant(tenantId, { branchId, staffId } = {}, conn = null) {
  const conditions = ['h.tenant_id = ?', 'h.status = ?', 'h.expires_at > NOW()', 'h.created_at > DATE_SUB(NOW(), INTERVAL ? MINUTE)'];
  const params = [tenantId, BOOKING_HOLD_STATUS.ACTIVE, liveWindowMinutes()];
  if (branchId) { conditions.push('h.branch_id = ?'); params.push(branchId); }
  if (staffId) { conditions.push('h.staff_id = ?'); params.push(staffId); }

  return db.query(
    `SELECT h.*, s.name AS service_name, u.name AS staff_name, b.name AS branch_name
       FROM booking_holds h
       JOIN services s ON s.service_id = h.service_id
       JOIN users u ON u.user_id = h.staff_id
       JOIN branches b ON b.branch_id = h.branch_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY h.expires_at ASC`,
    params,
    conn,
  );
}

async function create({
  tenantId, branchId, tenantCustomerId, serviceId, staffId,
  scheduledDate, scheduledTime, durationMinutes, holdMinutes, createdBy,
}, conn = null) {
  const holdId = generateId();
  const minutes = Number(holdMinutes) > 0 ? Number(holdMinutes) : LIMITS.BOOKING_HOLD_MINUTES;
  const payload = {
    hold_id: holdId,
    tenant_id: tenantId,
    branch_id: branchId,
    tenant_customer_id: tenantCustomerId ?? null,
    service_id: serviceId,
    staff_id: staffId,
    scheduled_date: scheduledDate,
    scheduled_time: scheduledTime,
    duration_minutes: durationMinutes,
    status: BOOKING_HOLD_STATUS.ACTIVE,
    hold_minutes: minutes,
    created_by: createdBy ?? null,
  };
  await db.query(
    `INSERT INTO booking_holds
       (hold_id, tenant_id, branch_id, tenant_customer_id, service_id, staff_id,
        scheduled_date, scheduled_time, duration_minutes, status, expires_at, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE), ?)`,
    [
      holdId, tenantId, branchId, payload.tenant_customer_id, serviceId, staffId,
      scheduledDate, scheduledTime, durationMinutes, payload.status, minutes, payload.created_by,
    ],
    conn,
  );
  enqueueWrite({ collection: 'booking_holds', operation: 'INSERT', payload, primaryKey: holdId, tenantId });
  return holdId;
}

async function setStatus(holdId, tenantId, { status, appointmentId = null, paymentId = null }, conn = null) {
  const released = ['released', 'expired', 'cancelled'].includes(status);
  await db.query(
    `UPDATE booking_holds
        SET status = ?,
            appointment_id = COALESCE(?, appointment_id),
            payment_id = COALESCE(?, payment_id),
            released_at = CASE WHEN ? = 1 THEN NOW() ELSE released_at END,
            updated_at = NOW()
      WHERE hold_id = ? AND tenant_id = ?`,
    [status, appointmentId, paymentId, released ? 1 : 0, holdId, tenantId],
    conn,
  );
  enqueueWrite({
    collection: 'booking_holds', operation: 'UPDATE',
    payload: { hold_id: holdId, tenant_id: tenantId, status, appointment_id: appointmentId },
    primaryKey: holdId, tenantId,
  });
}

async function expireDue(conn = null) {
  const result = await db.query(
    `UPDATE booking_holds
        SET status = ?, released_at = NOW(), updated_at = NOW()
      WHERE status = ?
        AND (
          expires_at <= NOW()
          OR created_at <= DATE_SUB(NOW(), INTERVAL ? MINUTE)
        )`,
    [BOOKING_HOLD_STATUS.EXPIRED, BOOKING_HOLD_STATUS.ACTIVE, liveWindowMinutes()],
    conn,
  );
  return result.affectedRows || 0;
}

async function attachCustomer(holdId, tenantId, tenantCustomerId, conn = null) {
  await db.query(
    `UPDATE booking_holds SET tenant_customer_id = ?, updated_at = NOW()
      WHERE hold_id = ? AND tenant_id = ?`,
    [tenantCustomerId, holdId, tenantId],
    conn,
  );
}

async function findByPaymentId(paymentId, tenantId, conn = null) {
  return db.queryOne(
    `SELECT h.*, s.name AS service_name, u.name AS staff_name, b.name AS branch_name
       FROM booking_holds h
       JOIN services s ON s.service_id = h.service_id
       JOIN users u ON u.user_id = h.staff_id
       JOIN branches b ON b.branch_id = h.branch_id
      WHERE h.tenant_id = ? AND (h.payment_id = ? OR h.hold_id = (
        SELECT reference_id FROM payments WHERE payment_id = ? AND tenant_id = ? AND reference_type = 'booking_hold'
      ))`,
    [tenantId, paymentId, paymentId, tenantId],
    conn,
  );
}

module.exports = {
  findById,
  findLiveById,
  listActiveByTenant,
  create,
  setStatus,
  expireDue,
  attachCustomer,
  findByPaymentId,
};
