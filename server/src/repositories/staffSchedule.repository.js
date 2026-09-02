'use strict';

const db               = require('../config/database');
const { enqueueWrite } = require('../utils/dualWrite');
const { generateId }   = require('../utils/crypto');

async function listByTenant(tenantId, { userId, branchId } = {}, conn = null) {
  const conditions = ['sc.tenant_id = ?'];
  const params = [tenantId];
  if (userId) { conditions.push('sc.user_id = ?'); params.push(userId); }
  if (branchId) { conditions.push('sc.branch_id = ?'); params.push(branchId); }

  return db.query(
    `SELECT sc.*, u.name AS staff_name, b.name AS branch_name
       FROM staff_schedules sc
       JOIN users u ON u.user_id = sc.user_id
       JOIN branches b ON b.branch_id = sc.branch_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY b.name ASC, sc.weekday ASC, sc.start_time ASC`,
    params,
    conn,
  );
}

async function findById(scheduleId, tenantId, conn = null) {
  return db.queryOne(
    'SELECT * FROM staff_schedules WHERE schedule_id = ? AND tenant_id = ?',
    [scheduleId, tenantId],
    conn,
  );
}

async function create({ tenantId, branchId, userId, weekday, startTime, endTime }, conn = null) {
  const scheduleId = generateId();
  const payload = {
    schedule_id: scheduleId,
    tenant_id: tenantId,
    branch_id: branchId,
    user_id: userId,
    weekday,
    start_time: startTime,
    end_time: endTime,
    status: 'active',
  };
  await db.query(
    `INSERT INTO staff_schedules
       (schedule_id, tenant_id, branch_id, user_id, weekday, start_time, end_time, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [scheduleId, tenantId, branchId, userId, weekday, startTime, endTime, 'active'],
    conn,
  );
  enqueueWrite({ collection: 'staff_schedules', operation: 'INSERT', payload, primaryKey: scheduleId, tenantId });
  return scheduleId;
}

async function remove(scheduleId, tenantId, conn = null) {
  const result = await db.query(
    'DELETE FROM staff_schedules WHERE schedule_id = ? AND tenant_id = ?',
    [scheduleId, tenantId],
    conn,
  );
  if (result.affectedRows) {
    enqueueWrite({
      collection: 'staff_schedules', operation: 'DELETE',
      payload: { schedule_id: scheduleId, tenant_id: tenantId },
      primaryKey: scheduleId, tenantId,
    });
  }
  return result.affectedRows > 0;
}

module.exports = { listByTenant, findById, create, remove };
