'use strict';

const db = require('../../config/database');

const AI_PLAN_NAMES = new Set(['professional', 'enterprise']);

async function resolvePlanId(planName, conn = null) {
  if (!planName) return null;
  const row = await db.queryOne(
    'SELECT plan_id FROM subscription_plans WHERE name = ?',
    [planName],
    conn,
  );
  return row?.plan_id || null;
}

async function planIncludesAi(tenantId) {
  const row = await db.queryOne(
    `SELECT t.subscription_plan,
            p.includes_ai_assistant AS by_id,
            p2.includes_ai_assistant AS by_name
       FROM tenants t
       LEFT JOIN subscription_plans p ON p.plan_id = t.plan_id
       LEFT JOIN subscription_plans p2 ON p2.name = t.subscription_plan
      WHERE t.tenant_id = ?`,
    [tenantId],
  );
  if (!row) return false;
  if (row.by_id != null) return Boolean(Number(row.by_id));
  if (row.by_name != null) return Boolean(Number(row.by_name));
  return AI_PLAN_NAMES.has(String(row.subscription_plan || '').toLowerCase());
}

module.exports = { resolvePlanId, planIncludesAi, AI_PLAN_NAMES };
