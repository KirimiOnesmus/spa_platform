'use strict';

const db = require('../config/database');
const { generateId } = require('../utils/crypto');
const { outcomeFromStatus, truncate, sanitizeQuery } = require('../utils/apiClientRequestLog');

async function insert(entry) {
  const logId = generateId();
  await db.query(
    `INSERT INTO api_client_request_logs (
        log_id, client_id, tenant_id, client_key, method, path, query_string,
        status_code, duration_ms, outcome, error_code, error_message, missing_scopes,
        ip_address, user_agent, origin, request_id
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      logId,
      entry.clientId || null,
      entry.tenantId || null,
      truncate(entry.clientKey, 100),
      truncate(entry.method || 'GET', 10),
      truncate(entry.path || '/', 255),
      sanitizeQuery(entry.query),
      Number(entry.statusCode) || 0,
      Math.max(0, Number(entry.durationMs) || 0),
      entry.outcome || outcomeFromStatus(entry.statusCode),
      truncate(entry.errorCode, 64),
      truncate(entry.errorMessage, 500),
      entry.missingScopes?.length ? JSON.stringify(entry.missingScopes) : null,
      truncate(entry.ip, 45),
      truncate(entry.userAgent, 500),
      truncate(entry.origin, 255),
      truncate(entry.requestId, 36),
    ],
  );
  return logId;
}

async function findAll({
  page = 1,
  limit = 25,
  search = '',
  clientId = '',
  tenantId = '',
  outcome = '',
  statusCode = '',
  dateFrom = '',
  dateTo = '',
} = {}) {
  const offset = (page - 1) * limit;
  const conditions = ['1=1'];
  const params = [];

  if (clientId) { conditions.push('l.client_id = ?'); params.push(clientId); }
  if (tenantId) { conditions.push('l.tenant_id = ?'); params.push(tenantId); }
  if (outcome) { conditions.push('l.outcome = ?'); params.push(outcome); }
  if (statusCode) { conditions.push('l.status_code = ?'); params.push(Number(statusCode)); }
  if (dateFrom) { conditions.push('l.created_at >= ?'); params.push(`${dateFrom} 00:00:00`); }
  if (dateTo) { conditions.push('l.created_at < DATE_ADD(?, INTERVAL 1 DAY)'); params.push(dateTo); }
  if (search) {
    const q = `%${search}%`;
    conditions.push(`(
      l.path LIKE ? OR l.client_key LIKE ? OR l.request_id LIKE ? OR
      l.error_message LIKE ? OR c.name LIKE ? OR t.name LIKE ?
    )`);
    params.push(q, q, q, q, q, q);
  }

  const where = `WHERE ${conditions.join(' AND ')}`;
  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT
         l.log_id AS logId,
         l.client_id AS clientId,
         l.tenant_id AS tenantId,
         c.name AS clientName,
         t.name AS tenantName,
         l.client_key AS clientKey,
         l.method,
         l.path,
         l.query_string AS queryString,
         l.status_code AS statusCode,
         l.duration_ms AS durationMs,
         l.outcome,
         l.error_code AS errorCode,
         l.error_message AS errorMessage,
         l.missing_scopes AS missingScopes,
         l.ip_address AS ipAddress,
         l.user_agent AS userAgent,
         l.origin,
         l.request_id AS requestId,
         l.created_at AS createdAt
       FROM api_client_request_logs l
       LEFT JOIN tenant_api_clients c ON c.client_id = l.client_id
       LEFT JOIN tenants t ON t.tenant_id = l.tenant_id
       ${where}
       ORDER BY l.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(
      `SELECT COUNT(*) AS total
         FROM api_client_request_logs l
         LEFT JOIN tenant_api_clients c ON c.client_id = l.client_id
         LEFT JOIN tenants t ON t.tenant_id = l.tenant_id
         ${where}`,
      params,
    ),
  ]);

  return {
    rows: rows.map((row) => ({
      ...row,
      missingScopes: parseJsonArray(row.missingScopes),
    })),
    total: Number(total ?? 0),
  };
}

function parseJsonArray(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

module.exports = {
  insert,
  findAll,
  outcomeFromStatus,
  sanitizeQuery,
};
