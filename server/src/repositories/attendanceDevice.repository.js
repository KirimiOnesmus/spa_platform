'use strict';

const db               = require('../config/database');
const { enqueueWrite } = require('../utils/dualWrite');
const { generateId }   = require('../utils/crypto');
const { ATTENDANCE_DEVICE_STATUS } = require('../config/constants');
const { applyInFilter } = require('../utils/branchAccess');

const DEVICE_COLUMNS = `
  d.device_id, d.tenant_id, d.branch_id, d.name, d.device_key, d.status,
  d.last_seen_at, d.provisioned_by, d.revoked_at, d.created_at, d.updated_at
`;

// Used by deviceAuthenticate on every scan; includes the hash and tenant status
// so authentication needs a single query.
async function findByKeyForAuth(deviceKey) {
  return db.queryOne(
    `SELECT d.device_id, d.tenant_id, d.branch_id, d.name, d.status,
            d.device_secret_hash,
            t.status AS tenant_status,
            b.is_active AS branch_active
       FROM attendance_devices d
       JOIN tenants t  ON t.tenant_id = d.tenant_id
       JOIN branches b ON b.branch_id = d.branch_id
      WHERE d.device_key = ?`,
    [deviceKey],
  );
}

async function findById(deviceId, tenantId) {
  return db.queryOne(
    `SELECT ${DEVICE_COLUMNS}, b.name AS branch_name
       FROM attendance_devices d
       JOIN branches b ON b.branch_id = d.branch_id
      WHERE d.device_id = ? AND d.tenant_id = ?`,
    [deviceId, tenantId],
  );
}

async function findByTenant(tenantId, { branchId, branchIds, status, search, page = 1, limit = 20 } = {}) {
  const offset     = (page - 1) * limit;
  const conditions = ['d.tenant_id = ?'];
  const params     = [tenantId];

  if (branchId) applyInFilter(conditions, params, 'd.branch_id', [branchId]);
  else applyInFilter(conditions, params, 'd.branch_id', branchIds);
  if (status)   { conditions.push('d.status = ?');    params.push(status); }
  if (search) { conditions.push('(d.name ILIKE ? OR b.name ILIKE ? OR d.device_key ILIKE ?)'); params.push(`%${search}%`, `%${search}%`, `%${search}%`); }

  const where = `WHERE ${conditions.join(' AND ')}`;

  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT ${DEVICE_COLUMNS}, b.name AS branch_name
         FROM attendance_devices d
         JOIN branches b ON b.branch_id = d.branch_id
         ${where}
        ORDER BY d.created_at DESC
        LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*) AS total FROM attendance_devices d JOIN branches b ON b.branch_id = d.branch_id ${where}`, params),
  ]);

  return { rows, total };
}

async function create({ tenantId, branchId, name, deviceKey, secretHash, provisionedBy }) {
  const deviceId = generateId();
  const payload = {
    device_id:      deviceId,
    tenant_id:      tenantId,
    branch_id:      branchId,
    name,
    device_key:     deviceKey,
    status:         ATTENDANCE_DEVICE_STATUS.ACTIVE,
    provisioned_by: provisionedBy ?? null,
  };

  await db.query(
    `INSERT INTO attendance_devices
       (device_id, tenant_id, branch_id, name, device_key, device_secret_hash, status, provisioned_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [deviceId, tenantId, branchId, name, deviceKey, secretHash,
     ATTENDANCE_DEVICE_STATUS.ACTIVE, provisionedBy ?? null],
  );

  // The secret hash is intentionally excluded from the mirrored payload.
  enqueueWrite({ collection: 'attendance_devices', operation: 'INSERT', payload, primaryKey: deviceId, tenantId });
  return deviceId;
}

async function revoke(deviceId, tenantId, revokedBy) {
  const result = await db.query(
    `UPDATE attendance_devices
        SET status = ?, revoked_at = NOW(), revoked_by = ?
      WHERE device_id = ? AND tenant_id = ? AND status = ?`,
    [ATTENDANCE_DEVICE_STATUS.REVOKED, revokedBy ?? null, deviceId, tenantId,
     ATTENDANCE_DEVICE_STATUS.ACTIVE],
  );

  if (!result.affectedRows) return false;

  enqueueWrite({
    collection: 'attendance_devices', operation: 'UPDATE',
    payload: { device_id: deviceId, tenant_id: tenantId, status: ATTENDANCE_DEVICE_STATUS.REVOKED },
    primaryKey: deviceId, tenantId,
  });
  return true;
}

function touchLastSeen(deviceId) {
  // Fire and forget — telemetry must not add latency to a scan.
  return db.query(
    'UPDATE attendance_devices SET last_seen_at = NOW() WHERE device_id = ?',
    [deviceId],
  );
}

module.exports = {
  findByKeyForAuth,
  findById,
  findByTenant,
  create,
  revoke,
  touchLastSeen,
};
