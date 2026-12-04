'use strict';

const db               = require('../config/database');
const { enqueueWrite } = require('../utils/dualWrite');
const { generateId }   = require('../utils/crypto');



async function findById(userId, { includeSensitive = false } = {}) {
  const sensitiveFields = includeSensitive
    ? ', password_hash, totp_secret'
    : '';

  return db.queryOne(
    `SELECT user_id, tenant_id, role, name, email, phone, job_title, photo_url,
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
            STRING_AGG(uba.branch_id, ',' ORDER BY b.name),
            ''
          ) AS branch_ids,
          COALESCE(
            STRING_AGG(DISTINCT b.name, ', ' ORDER BY b.name),
            ''
          ) AS branch_names
       FROM users u
       LEFT JOIN tenants t ON t.tenant_id = u.tenant_id
       LEFT JOIN user_branch_assignments uba ON uba.user_id = u.user_id
       LEFT JOIN branches b ON b.branch_id = uba.branch_id AND b.is_active = 1
       ${where}
       GROUP BY u.user_id, t.name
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

async function findByTenant(tenantId, { role, status, search, excludeRole, branchIds, page = 1, limit = 20 } = {}) {
  const offset     = (page - 1) * limit;
  const conditions = ['u.tenant_id = ?'];
  const params     = [tenantId];

  if (role)   { conditions.push('u.role = ?');   params.push(role);   }
  if (status) { conditions.push('u.status = ?'); params.push(status); }
  if (excludeRole) { conditions.push('u.role <> ?'); params.push(excludeRole); }
  if (search) { conditions.push('(u.name ILIKE ? OR u.email ILIKE ? OR COALESCE(u.job_title, \'\') ILIKE ?)'); params.push(`%${search}%`, `%${search}%`, `%${search}%`); }
  if (branchIds !== null && branchIds !== undefined) {
    if (!branchIds.length) {
      conditions.push('1 = 0');
    } else {
      conditions.push(`EXISTS (
        SELECT 1 FROM user_branch_assignments scoped
         WHERE scoped.user_id = u.user_id
           AND scoped.branch_id IN (${branchIds.map(() => '?').join(',')})
      )`);
      params.push(...branchIds);
    }
  }

  const where = `WHERE ${conditions.join(' AND ')}`;

  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT u.user_id, u.tenant_id, u.role, u.name, u.email, u.phone,
              u.job_title, u.photo_url, u.status, u.totp_enabled, u.last_login_at, u.created_at,
              COALESCE(STRING_AGG(uba.branch_id, ',' ORDER BY b.name), '') AS branch_ids,
              COALESCE(STRING_AGG(DISTINCT b.name, ', ' ORDER BY b.name), '') AS branch_names
         FROM users u
         LEFT JOIN user_branch_assignments uba ON uba.user_id = u.user_id
         LEFT JOIN branches b ON b.branch_id = uba.branch_id AND b.is_active = 1
        ${where}
        GROUP BY u.user_id
        ORDER BY u.created_at DESC
        LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*) AS total FROM users u ${where}`, params),
  ]);

  return {
    rows: rows.map((row) => ({
      ...row,
      branch_ids: row.branch_ids ? row.branch_ids.split(',').filter(Boolean) : [],
      branch_names: row.branch_names || '',
    })),
    total,
  };
}

async function create({
  tenantId, ctxTenantId, role, name, email, phone, jobTitle, photoUrl,
  passwordHash, status = 'active', createdBy, mustChangePassword = true,
}) {
  const userId = generateId();
  const resolvedTenantId = tenantId ?? ctxTenantId ?? null;

  const payload = {
    user_id:       userId,
    tenant_id:     resolvedTenantId,
    role,
    name,
    email:         email.toLowerCase(),
    phone:         phone     ?? null,
    job_title:     jobTitle  ?? null,
    photo_url:     photoUrl  ?? null,
    password_hash: passwordHash,
    status,
    must_change_password: mustChangePassword ? 1 : 0,
    created_by:    createdBy ?? null,
  };

  await db.query(
    `INSERT INTO users
       (user_id, tenant_id, role, name, email, phone, job_title, photo_url,
        password_hash, status, must_change_password, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      payload.user_id, payload.tenant_id, payload.role,
      payload.name, payload.email, payload.phone, payload.job_title, payload.photo_url,
      payload.password_hash, payload.status, payload.must_change_password, payload.created_by,
    ],
  );

  // Mirror: exclude password_hash from secondary store
  const { password_hash, ...mirrorPayload } = payload;
  enqueueWrite({
    collection:  'users',
    operation:   'INSERT',
    payload:     mirrorPayload,
    primaryKey:  userId,
    tenantId:    resolvedTenantId ?? 'platform',
  });

  return userId;
}

async function update(userId, fields) {
  const allowed = ['name', 'phone', 'job_title', 'photo_url', 'status', 'role', 'tenant_id', 'must_change_password', 'email_verified',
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

async function assignBranch({ userId, tenantId, ctxTenantId, branchId, assignedBy }) {
  const assignmentId = generateId();
  const resolvedTenantId = tenantId ?? ctxTenantId;

  await db.query(
    `INSERT INTO user_branch_assignments
       (assignment_id, user_id, tenant_id, branch_id, assigned_by)
     VALUES (?, ?, ?, ?, ?)`,
    [assignmentId, userId, resolvedTenantId, branchId, assignedBy ?? null],
  );

  enqueueWrite({
    collection: 'user_branch_assignments',
    operation:  'INSERT',
    payload:    { assignment_id: assignmentId, user_id: userId, tenant_id: resolvedTenantId, branch_id: branchId },
    primaryKey: assignmentId,
    tenantId: resolvedTenantId,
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
