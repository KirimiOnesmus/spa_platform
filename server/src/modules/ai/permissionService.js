'use strict';

const db = require('../../config/database');
const { AI_PLATFORM_TOOLS } = require('../../config/constants');
const { isPlatformTool, isBlockedTool } = require('./aiRules');

async function isTenantAiEnabled(tenantId) {
  const row = await db.queryOne(
    'SELECT ai_enabled FROM ai_tenant_config WHERE tenant_id = ?',
    [tenantId],
  );
  if (!row) return true;
  return Boolean(row.ai_enabled);
}

async function isAllowed(tenantId, toolName) {
  if (!toolName || isBlockedTool(toolName)) return false;
  const row = await db.queryOne(
    'SELECT enabled FROM ai_tool_permissions WHERE tenant_id = ? AND tool_name = ?',
    [tenantId, toolName],
  );
  if (!row) return true;
  return Boolean(row.enabled);
}

async function listAllowed(tenantId) {
  const enabled = [];
  for (const name of AI_PLATFORM_TOOLS) {
    if (await isAllowed(tenantId, name)) enabled.push(name);
  }
  return enabled;
}

async function getTenantConfig(tenantId) {
  const row = await db.queryOne(
    `SELECT ai_enabled, greeting, tone, public_description
       FROM ai_tenant_config
      WHERE tenant_id = ?`,
    [tenantId],
  );
  return {
    aiEnabled: row ? Boolean(Number(row.ai_enabled)) : true,
    greeting: row?.greeting || null,
    tone: row?.tone || null,
    publicDescription: row?.public_description || null,
  };
}

async function updatePublicConfig(tenantId, { greeting, tone, publicDescription }) {
  await db.query(
    `INSERT INTO ai_tenant_config (tenant_id, ai_enabled, greeting, tone, public_description)
     VALUES (?, 1, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       greeting = VALUES(greeting),
       tone = VALUES(tone),
       public_description = VALUES(public_description)`,
    [tenantId, greeting || null, tone || null, publicDescription || null],
  );
  return getTenantConfig(tenantId);
}

async function listTenantConfigs({ page = 1, limit = 50 } = {}) {
  const offset = (page - 1) * limit;
  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT t.tenant_id, t.name, t.status, COALESCE(c.ai_enabled, 1) AS ai_enabled
         FROM tenants t
         LEFT JOIN ai_tenant_config c ON c.tenant_id = t.tenant_id
        ORDER BY t.name ASC
        LIMIT ? OFFSET ?`,
      [limit, offset],
    ),
    db.query('SELECT COUNT(*) AS total FROM tenants'),
  ]);
  return { rows, total };
}

async function setTenantAiEnabled(tenantId, enabled) {
  const tenant = await db.queryOne('SELECT tenant_id FROM tenants WHERE tenant_id = ?', [tenantId]);
  if (!tenant) return false;
  await db.query(
    `INSERT INTO ai_tenant_config (tenant_id, ai_enabled)
     VALUES (?, ?)
     ON DUPLICATE KEY UPDATE ai_enabled = VALUES(ai_enabled)`,
    [tenantId, enabled ? 1 : 0],
  );
  return true;
}

module.exports = {
  isPlatformTool,
  isBlockedTool,
  isTenantAiEnabled,
  isAllowed,
  listAllowed,
  getTenantConfig,
  updatePublicConfig,
  listTenantConfigs,
  setTenantAiEnabled,
};
