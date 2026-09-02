'use strict';

const db               = require('../config/database');
const { enqueueWrite } = require('../utils/dualWrite');
const { generateId }   = require('../utils/crypto');

async function listByTenant(tenantId, { userId, branchId } = {}, conn = null) {
  const conditions = ['t.tenant_id = ?', "t.status = 'active'"];
  const params = [tenantId];
  if (userId) { conditions.push('t.user_id = ?'); params.push(userId); }
  if (branchId) { conditions.push('(t.branch_id IS NULL OR t.branch_id = ?)'); params.push(branchId); }

  return db.query(
    `SELECT t.*, u.name AS staff_name, b.name AS branch_name
       FROM staff_time_off t
       JOIN users u ON u.user_id = t.user_id
       LEFT JOIN branches b ON b.branch_id = t.branch_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY t.starts_at DESC`,
    params,
    conn,
  );
}

async function findById(timeOffId, tenantId, conn = null) {
  return db.queryOne(
    'SELECT * FROM staff_time_off WHERE time_off_id = ? AND tenant_id = ?',
    [timeOffId, tenantId],
    conn,
  );
}

async function create({ tenantId, userId, branchId, startsAt, endsAt, reason }, conn = null) {
  const timeOffId = generateId();
  const payload = {
    time_off_id: timeOffId,
    tenant_id: tenantId,
    user_id: userId,
    branch_id: branchId ?? null,
    starts_at: startsAt,
    ends_at: endsAt,
    reason: reason ?? null,
    status: 'active',
  };
  await db.query(
    `INSERT INTO staff_time_off
       (time_off_id, tenant_id, user_id, branch_id, starts_at, ends_at, reason, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [timeOffId, tenantId, userId, payload.branch_id, startsAt, endsAt, payload.reason, 'active'],
    conn,
  );
  enqueueWrite({ collection: 'staff_time_off', operation: 'INSERT', payload, primaryKey: timeOffId, tenantId });
  return timeOffId;
}

async function cancel(timeOffId, tenantId, conn = null) {
  const result = await db.query(
    `UPDATE staff_time_off SET status = 'cancelled', updated_at = NOW()
      WHERE time_off_id = ? AND tenant_id = ? AND status = 'active'`,
    [timeOffId, tenantId],
    conn,
  );
  if (result.affectedRows) {
    enqueueWrite({
      collection: 'staff_time_off', operation: 'UPDATE',
      payload: { time_off_id: timeOffId, tenant_id: tenantId, status: 'cancelled' },
      primaryKey: timeOffId, tenantId,
    });
  }
  return result.affectedRows > 0;
}

module.exports = { listByTenant, findById, create, cancel };
