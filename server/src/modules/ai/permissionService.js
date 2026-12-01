'use strict';

const db = require('../../config/database');
const { AI_PLATFORM_TOOLS } = require('../../config/constants');
const { isPlatformTool, isBlockedTool } = require('./aiRules');
const { planIncludesAi } = require('./planAccess');

async function isTenantAiEnabled(tenantId) {
  try {
    return await planIncludesAi(tenantId);
  } catch {
    return false;
  }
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
  const [row, aiEnabled] = await Promise.all([
    db.queryOne(
      `SELECT greeting, tone, public_description
         FROM ai_tenant_config
        WHERE tenant_id = ?`,
      [tenantId],
    ),
    isTenantAiEnabled(tenantId),
  ]);
  return {
    aiEnabled,
    greeting: row?.greeting || null,
    tone: row?.tone || null,
    publicDescription: row?.public_description || null,
  };
}

async function updatePublicConfig(tenantId, { greeting, tone, publicDescription }) {
  await db.query(
    `INSERT INTO ai_tenant_config (tenant_id, ai_enabled, greeting, tone, public_description)
     VALUES (?, 1, ?, ?, ?)
     ON CONFLICT (tenant_id) DO UPDATE SET
       greeting = EXCLUDED.greeting,
       tone = EXCLUDED.tone,
       public_description = EXCLUDED.public_description`,
    [tenantId, greeting || null, tone || null, publicDescription || null],
  );
  return getTenantConfig(tenantId);
}

async function listTenantConfigs({ page = 1, limit = 50 } = {}) {
  const offset = (page - 1) * limit;
  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT t.tenant_id, t.name, t.status, t.subscription_plan,
              COALESCE(p.includes_ai_assistant, p2.includes_ai_assistant, 0) AS includes_ai_assistant,
              COALESCE(u.cost_used_usd, 0) AS cost_used_usd,
              u.billing_period_start, u.quota_exceeded_at
         FROM tenants t
         LEFT JOIN subscription_plans p ON p.plan_id = t.plan_id
         LEFT JOIN subscription_plans p2 ON p2.name = t.subscription_plan
         LEFT JOIN tenant_ai_usage u ON u.tenant_id = t.tenant_id
        ORDER BY t.name ASC
        LIMIT ? OFFSET ?`,
      [limit, offset],
    ),
    db.query('SELECT COUNT(*) AS total FROM tenants'),
  ]);
  return { rows, total };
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
};
