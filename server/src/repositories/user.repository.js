'use strict';

const db               = require('../config/database');
const { enqueueWrite } = require('../utils/dualWrite');
const { generateId }   = require('../utils/crypto');



async function findById(userId, { includeSensitive = false } = {}) {
  const sensitiveFields = includeSensitive
    ? ', password_hash, totp_secret'
    : '';

  return db.queryOne(
    `SELECT user_id, tenant_id, role, name, email, phone,
            status, totp_enabled, totp_verified_at,
            failed_login_attempts, locked_until,
            last_login_at, password_changed_at, must_change_password, email_verified,
            created_at, updated_at, created_by
            ${sensitiveFields}
       FROM users
      WHERE user_id = ?`,
    [userId],
  );
}

async function findByEmail(email, { includeSensitive = false } = {}) {
  const sensitiveFields = includeSensitive
    ? ', password_hash, totp_secret'
    : '';

  return db.queryOne(
    `SELECT user_id, tenant_id, role, name, email, phone,
            status, totp_enabled, failed_login_attempts, locked_until
            ${sensitiveFields}
       FROM users
      WHERE email = ?`,
    [email],
  );
}

async function findSystemAdmins({ status, page = 1, limit = 20, search = '' } = {}) {
  const offset = (page - 1) * limit;
  const conditions = ["role = 'system_admin'", 'tenant_id IS NULL'];
  const params = [];

  if (status) { conditions.push('status = ?'); params.push(status); }
  if (search) {
    conditions.push('(name LIKE ? OR email LIKE ? OR phone LIKE ?)');
    const q = `%${search}%`;
    params.push(q, q, q);
  }

  const where = `WHERE ${conditions.join(' AND ')}`;
  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT user_id, tenant_id, role, name, email, phone, status,
              totp_enabled, last_login_at, created_at, email_verified
         FROM users ${where}
        ORDER BY created_at DESC
        LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*) AS total FROM users ${where}`, params),
  ]);

  return { rows, total };
}

async function findAllUsers({ role, tenantId, status, page = 1, limit = 20, search = '' } = {}) {
  const offset = (page - 1) * limit;
  const conditions = ['1=1'];
  const params = [];

  if (role) { conditions.push('u.role = ?'); params.push(role); }
  if (tenantId) { conditions.push('u.tenant_id = ?'); params.push(tenantId); }
  if (status) { conditions.push('u.status = ?'); params.push(status); }
  if (search) {
    conditions.push('(u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ? OR t.name LIKE ?)');
    const q = `%${search}%`;
    params.push(q, q, q, q);
  }

  const where = `WHERE ${conditions.join(' AND ')}`;

  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT
          u.user_id, u.tenant_id, t.name AS tenant_name, u.role, u.name, u.email, u.phone,
          u.status, u.totp_enabled, u.last_login_at, u.created_at, u.email_verified,
          u.must_change_password,
          COALESCE(
            GROUP_CONCAT(DISTINCT uba.branch_id ORDER BY b.name SEPARATOR ','),
            ''
          ) AS branch_ids,
          COALESCE(
            GROUP_CONCAT(DISTINCT b.name ORDER BY b.name SEPARATOR ', '),
            ''
          ) AS branch_names
       FROM users u
       LEFT JOIN tenants t ON t.tenant_id = u.tenant_id
       LEFT JOIN user_branch_assignments uba ON uba.user_id = u.user_id
       LEFT JOIN branches b ON b.branch_id = uba.branch_id AND b.is_active = 1
       ${where}
       GROUP BY u.user_id
       ORDER BY u.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*) AS total FROM users u LEFT JOIN tenants t ON t.tenant_id = u.tenant_id ${where}`, params),
  ]);

  return {
    rows: rows.map((row) => ({
      ...row,
      must_change_password: Boolean(row.must_change_password),
      branch_ids: row.branch_ids ? row.branch_ids.split(',').filter(Boolean) : [],
      branch_names: row.branch_names ? row.branch_names : '',
    })),
    total,
  };
}

async function listUserOptions() {
  const [tenants, branches] = await Promise.all([
    db.query(
      `SELECT tenant_id, name, status
         FROM tenants
        WHERE status <> 'closed'
        ORDER BY name ASC`,
    ),
    db.query(
      `SELECT branch_id, tenant_id, name, location_type
         FROM branches
        WHERE is_active = 1
        ORDER BY name ASC`,
    ),
  ]);

  return { tenants, branches };
}

async function findByTenant(tenantId, { role, status, page = 1, limit = 20 } = {}) {
  const offset     = (page - 1) * limit;
  const conditions = ['tenant_id = ?'];
  const params     = [tenantId];

  if (role)   { conditions.push('role = ?');   params.push(role);   }
  if (status) { conditions.push('status = ?'); params.push(status); }

  const where = `WHERE ${conditions.join(' AND ')}`;

  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT user_id, tenant_id, role, name, email, phone, status,
              totp_enabled, last_login_at, created_at
         FROM users ${where}
        ORDER BY created_at DESC
        LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*) AS total FROM users ${where}`, params),
  ]);

  return { rows, total };
}

async function create({
  tenantId, role, name, email, phone,
  passwordHash, status = 'active', createdBy,
}) {
  const userId = generateId();

  const payload = {
    user_id:       userId,
    tenant_id:     tenantId  ?? null,
    role,
    name,
    email:         email.toLowerCase(),
    phone:         phone     ?? null,
    password_hash: passwordHash,
    status,
    created_by:    createdBy ?? null,
  };

  await db.query(
    `INSERT INTO users
       (user_id, tenant_id, role, name, email, phone, password_hash, status, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      payload.user_id, payload.tenant_id, payload.role,
      payload.name, payload.email, payload.phone,
      payload.password_hash, payload.status, payload.created_by,
    ],
  );

  // Mirror: exclude password_hash from secondary store
  const { password_hash, ...mirrorPayload } = payload;
  enqueueWrite({
    collection:  'users',
    operation:   'INSERT',
    payload:     mirrorPayload,
    primaryKey:  userId,
    tenantId:    tenantId ?? 'platform',
  });

  return userId;
}

async function update(userId, fields) {
  const allowed = ['name', 'phone', 'status', 'role', 'tenant_id', 'must_change_password', 'email_verified',
                   'failed_login_attempts', 'locked_until', 'last_login_at',
                   'password_changed_at', 'password_hash', 'totp_enabled', 'totp_secret', 'totp_verified_at'];

  const updates = Object.entries(fields)
    .filter(([key]) => allowed.includes(key))
    .map(([key]) => `${key} = ?`);

  if (updates.length === 0) return false;

  const values = Object.entries(fields)
    .filter(([key]) => allowed.includes(key))
    .map(([, val]) => val);

  await db.query(
    `UPDATE users SET ${updates.join(', ')}, updated_at = NOW() WHERE user_id = ?`,
    [...values, userId],
  );

  // Mirror: exclude sensitive fields
  const { totp_secret, password_hash, ...mirrorFields } = fields;
  const user = await findById(userId);

  enqueueWrite({
    collection:  'users',
    operation:   'UPDATE',
    payload:     { user_id: userId, tenant_id: user?.tenant_id, ...mirrorFields },
    primaryKey:  userId,
    tenantId:    user?.tenant_id ?? 'platform',
  });

  return true;
}

async function getBranchAssignments(userId) {
  return db.query(
    `SELECT uba.branch_id, b.name AS branch_name, b.location_type
       FROM user_branch_assignments uba
       JOIN branches b ON b.branch_id = uba.branch_id
      WHERE uba.user_id = ?
        AND b.is_active = TRUE`,
    [userId],
  );
}

async function assignBranch({ userId, tenantId, branchId, assignedBy }) {
  const assignmentId = generateId();

  await db.query(
    `INSERT INTO user_branch_assignments
       (assignment_id, user_id, tenant_id, branch_id, assigned_by)
     VALUES (?, ?, ?, ?, ?)`,
    [assignmentId, userId, tenantId, branchId, assignedBy ?? null],
  );

  enqueueWrite({
    collection: 'user_branch_assignments',
    operation:  'INSERT',
    payload:    { assignment_id: assignmentId, user_id: userId, tenant_id: tenantId, branch_id: branchId },
    primaryKey: assignmentId,
    tenantId,
  });

  return assignmentId;
}

async function removeBranchAssignment({ userId, branchId }) {
  await db.query(
    `DELETE FROM user_branch_assignments WHERE user_id = ? AND branch_id = ?`,
    [userId, branchId],
  );

  enqueueWrite({
    collection: 'user_branch_assignments',
    operation:  'DELETE',
    payload:    { user_id: userId, branch_id: branchId },
    primaryKey: `${userId}:${branchId}`,
    tenantId:   null,
  });
}

module.exports = {
  findById,
  findByEmail,
  findByTenant,
  findSystemAdmins,
  findAllUsers,
  listUserOptions,
  create,
  update,
  getBranchAssignments,
  assignBranch,
  removeBranchAssignment,
};
