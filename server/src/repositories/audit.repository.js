'use strict';

const db = require('../config/database');

async function findAll({
  page = 1,
  limit = 25,
  search = '',
  action = '',
  actorRole = '',
  tenantId = '',
  status = '',
  dateFrom = '',
  dateTo = '',
} = {}) {
  const offset = (page - 1) * limit;
  const conditions = ['1=1'];
  const params = [];

  if (action) { conditions.push('a.action = ?'); params.push(action); }
  if (actorRole) { conditions.push('a.actor_role = ?'); params.push(actorRole); }
  if (tenantId) { conditions.push('a.tenant_id = ?'); params.push(tenantId); }
  if (status) { conditions.push('a.status = ?'); params.push(status); }
  if (dateFrom) { conditions.push('a.created_at >= ?'); params.push(`${dateFrom} 00:00:00`); }
  if (dateTo) { conditions.push('a.created_at < DATE_ADD(?, INTERVAL 1 DAY)'); params.push(dateTo); }
  if (search) {
    const q = `%${search}%`;
    conditions.push(`(
      a.action LIKE ? OR a.target_type LIKE ? OR a.target_id LIKE ? OR
      a.actor_id LIKE ? OR u.name LIKE ? OR u.email LIKE ? OR
      tu.name LIKE ? OR tu.email LIKE ? OR
      t.name LIKE ? OR a.ip_address LIKE ? OR a.request_id LIKE ?
    )`);
    params.push(q, q, q, q, q, q, q, q, q, q, q);
  }

  const where = `WHERE ${conditions.join(' AND ')}`;

  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT
         a.audit_id,
         a.actor_id,
         COALESCE(
           NULLIF(u.name, ''),
           NULLIF(tu.name, ''),
           NULLIF(JSON_UNQUOTE(JSON_EXTRACT(a.changes, '$.email')), ''),
           CASE a.actor_role
             WHEN 'system_admin' THEN 'System Admin'
             WHEN 'owner' THEN 'Owner'
             WHEN 'manager' THEN 'Manager'
             WHEN 'dispatch_officer' THEN 'Dispatch Officer'
             WHEN 'staff' THEN 'Staff'
             ELSE NULL
           END,
           'System'
         ) AS actor_name,
         COALESCE(u.email, tu.email, JSON_UNQUOTE(JSON_EXTRACT(a.changes, '$.email'))) AS actor_email,
         COALESCE(a.actor_role, u.role, tu.role) AS actor_role,
         a.tenant_id,
         t.name AS tenant_name,
         a.branch_id,
         b.name AS branch_name,
         a.action,
         a.target_type,
         a.target_id,
         a.changes,
         a.ip_address,
         a.user_agent,
         a.request_id,
         a.status,
         a.failure_reason,
         a.created_at
       FROM audit_logs a
       LEFT JOIN users u ON u.user_id = a.actor_id
       LEFT JOIN users tu ON tu.user_id = a.target_id AND a.actor_id IS NULL
       LEFT JOIN tenants t ON t.tenant_id = a.tenant_id
       LEFT JOIN branches b ON b.branch_id = a.branch_id
       ${where}
       ORDER BY a.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*) AS total
      FROM audit_logs a
      LEFT JOIN users u ON u.user_id = a.actor_id
      LEFT JOIN users tu ON tu.user_id = a.target_id AND a.actor_id IS NULL
      LEFT JOIN tenants t ON t.tenant_id = a.tenant_id
      ${where}`, params),
  ]);

  return {
    rows: rows.map((row) => ({
      ...row,
      changes: typeof row.changes === 'string' ? safeJson(row.changes) : row.changes,
    })),
    total: Number(total),
  };
}

function safeJson(value) {
  try { return JSON.parse(value); } catch { return value; }
}

module.exports = { findAll };
