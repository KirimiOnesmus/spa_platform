'use strict';

const db          = require('../config/database');
const { generateId } = require('../utils/crypto');
const logger      = require('../utils/logger');

function auditLog({
  req,
  action,
  targetType,
  targetId,
  changes,
  status        = 'success',
  failureReason = null,
  tenantId,
  branchId,
  actorId,
  actorRole,
}) {
  const auditId     = generateId();
  const resolvedActorId   = actorId   ?? req?.user?.userId   ?? null;
  const resolvedActorRole = actorRole ?? req?.user?.role     ?? null;
  const resolvedTenantId = tenantId ?? req?.user?.tenantId ?? null;
  const resolvedBranchId = branchId ?? null;
  const ipAddress   = req?.ip               ?? null;
  const userAgent   = req?.headers?.['user-agent']?.slice(0, 500) ?? null;
  const requestId   = req?.id               ?? null;

  const sanitized = changes ? sanitizeChanges(changes) : null;

  db.query(
    `INSERT INTO audit_logs
       (audit_id, actor_id, actor_role, tenant_id, branch_id,
        action, target_type, target_id, changes,
        ip_address, user_agent, request_id,
        status, failure_reason, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
    [
      auditId,
      resolvedActorId,
      resolvedActorRole,
      resolvedTenantId,
      resolvedBranchId,
      action,
      targetType  ?? null,
      targetId    ?? null,
      sanitized   ? JSON.stringify(sanitized) : null,
      ipAddress,
      userAgent,
      requestId,
      status,
      failureReason,
    ],
  ).catch((err) => {
 
    logger.error({ err, action, actorId: resolvedActorId }, 'Audit log write failed');
  });
}

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordHash',
  'password_hash',
  'totpSecret',
  'totp_secret',
  'token',
  'tokenHash',
  'token_hash',
  'clientSecret',
  'client_secret',
  'credentialsRef',
  'credentials_ref',
  'apiKey',
  'api_key',
  'qrToken',
  'deviceSecret',
  'device_secret',
  'device_secret_hash',
]);

function sanitizeChanges(obj, depth = 0) {
  if (depth > 5 || typeof obj !== 'object' || obj === null) return obj;

  return Object.fromEntries(
    Object.entries(obj)
      .filter(([key]) => !SENSITIVE_KEYS.has(key))
      .map(([key, val]) => [
        key,
        typeof val === 'object' ? sanitizeChanges(val, depth + 1) : val,
      ]),
  );
}

module.exports = { auditLog };
