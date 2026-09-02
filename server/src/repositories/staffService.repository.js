'use strict';

const db               = require('../config/database');
const { enqueueWrite } = require('../utils/dualWrite');
const { generateId }   = require('../utils/crypto');
const { STAFF_ASSIGNMENT_STATUS } = require('../config/constants');

const COLUMNS = `
  ss.staff_service_id, ss.tenant_id, ss.branch_id, ss.user_id, ss.service_id,
  ss.status, ss.duration_override_minutes, ss.price_override_kes, ss.created_at, ss.updated_at,
  u.name AS staff_name, s.name AS service_name, b.name AS branch_name
`;

async function listByTenant(tenantId, { userId, branchId, serviceId, status } = {}, conn = null) {
  const conditions = ['ss.tenant_id = ?'];
  const params = [tenantId];
  if (userId) { conditions.push('ss.user_id = ?'); params.push(userId); }
  if (branchId) { conditions.push('ss.branch_id = ?'); params.push(branchId); }
  if (serviceId) { conditions.push('ss.service_id = ?'); params.push(serviceId); }
  if (status) { conditions.push('ss.status = ?'); params.push(status); }

  return db.query(
    `SELECT ${COLUMNS}
       FROM staff_services ss
       JOIN users u ON u.user_id = ss.user_id
       JOIN services s ON s.service_id = ss.service_id
       JOIN branches b ON b.branch_id = ss.branch_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY b.name ASC, s.name ASC, u.name ASC`,
    params,
    conn,
  );
}

async function findById(staffServiceId, tenantId, conn = null) {
  return db.queryOne(
    `SELECT ${COLUMNS}
       FROM staff_services ss
       JOIN users u ON u.user_id = ss.user_id
       JOIN services s ON s.service_id = ss.service_id
       JOIN branches b ON b.branch_id = ss.branch_id
      WHERE ss.staff_service_id = ? AND ss.tenant_id = ?`,
    [staffServiceId, tenantId],
    conn,
  );
}

async function findAssignment(tenantId, branchId, userId, serviceId, conn = null) {
  return db.queryOne(
    `SELECT * FROM staff_services
      WHERE tenant_id = ? AND branch_id = ? AND user_id = ? AND service_id = ?`,
    [tenantId, branchId, userId, serviceId],
    conn,
  );
}

async function create({ tenantId, branchId, userId, serviceId, durationOverrideMinutes, priceOverrideKes }, conn = null) {
  const staffServiceId = generateId();
  const payload = {
    staff_service_id: staffServiceId,
    tenant_id: tenantId,
    branch_id: branchId,
    user_id: userId,
    service_id: serviceId,
    status: STAFF_ASSIGNMENT_STATUS.ACTIVE,
    duration_override_minutes: durationOverrideMinutes ?? null,
    price_override_kes: priceOverrideKes ?? null,
  };
  await db.query(
    `INSERT INTO staff_services
       (staff_service_id, tenant_id, branch_id, user_id, service_id, status,
        duration_override_minutes, price_override_kes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      staffServiceId, tenantId, branchId, userId, serviceId, payload.status,
      payload.duration_override_minutes, payload.price_override_kes,
    ],
    conn,
  );
  enqueueWrite({ collection: 'staff_services', operation: 'INSERT', payload, primaryKey: staffServiceId, tenantId });
  return staffServiceId;
}

async function update(staffServiceId, tenantId, fields, conn = null) {
  const allowed = ['status', 'duration_override_minutes', 'price_override_kes'];
  const updates = Object.entries(fields).filter(([k]) => allowed.includes(k));
  if (!updates.length) return false;
  await db.query(
    `UPDATE staff_services SET ${updates.map(([k]) => `${k} = ?`).join(', ')}, updated_at = NOW()
      WHERE staff_service_id = ? AND tenant_id = ?`,
    [...updates.map(([, v]) => v), staffServiceId, tenantId],
    conn,
  );
  enqueueWrite({
    collection: 'staff_services', operation: 'UPDATE',
    payload: { staff_service_id: staffServiceId, tenant_id: tenantId, ...fields },
    primaryKey: staffServiceId, tenantId,
  });
  return true;
}

async function remove(staffServiceId, tenantId, conn = null) {
  const result = await db.query(
    'DELETE FROM staff_services WHERE staff_service_id = ? AND tenant_id = ?',
    [staffServiceId, tenantId],
    conn,
  );
  if (result.affectedRows) {
    enqueueWrite({
      collection: 'staff_services', operation: 'DELETE',
      payload: { staff_service_id: staffServiceId, tenant_id: tenantId },
      primaryKey: staffServiceId, tenantId,
    });
  }
  return result.affectedRows > 0;
}

module.exports = { listByTenant, findById, findAssignment, create, update, remove };
