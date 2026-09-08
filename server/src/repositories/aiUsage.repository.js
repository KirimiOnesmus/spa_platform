'use strict';

const db = require('../config/database');
const aiConfig = require('../config/ai');

function periodStart(date = new Date()) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-01`;
}

function estimateCostUsd(usage = {}) {
  const input = Number(usage.inputTokens || 0);
  const output = Number(usage.outputTokens || 0);
  const { inputUsdPerMillion, outputUsdPerMillion } = aiConfig.pricing;
  return (input / 1e6) * inputUsdPerMillion + (output / 1e6) * outputUsdPerMillion;
}

async function getOrCreate(tenantId) {
  const start = periodStart();
  const existing = await db.queryOne(
    'SELECT tenant_id, billing_period_start, cost_used_usd, quota_exceeded_at FROM tenant_ai_usage WHERE tenant_id = ?',
    [tenantId],
  );
  if (!existing) {
    await db.query(
      `INSERT INTO tenant_ai_usage (tenant_id, billing_period_start, cost_used_usd)
       VALUES (?, ?, 0)`,
      [tenantId, start],
    );
    return {
      tenant_id: tenantId,
      billing_period_start: start,
      cost_used_usd: 0,
      quota_exceeded_at: null,
    };
  }
  const stored = existing.billing_period_start instanceof Date
    ? existing.billing_period_start.toISOString().slice(0, 10)
    : String(existing.billing_period_start).slice(0, 10);
  if (stored !== start) {
    await db.query(
      `UPDATE tenant_ai_usage
          SET billing_period_start = ?, cost_used_usd = 0, quota_exceeded_at = NULL
        WHERE tenant_id = ?`,
      [start, tenantId],
    );
    return {
      tenant_id: tenantId,
      billing_period_start: start,
      cost_used_usd: 0,
      quota_exceeded_at: null,
    };
  }
  return existing;
}

async function isWithinCap(tenantId) {
  try {
    const row = await getOrCreate(tenantId);
    return Number(row.cost_used_usd || 0) < aiConfig.costCap.enforcementCheckpointUsd;
  } catch {
    return true;
  }
}

async function increment(tenantId, usage) {
  const cost = estimateCostUsd(usage);
  if (cost <= 0) return 0;
  const row = await getOrCreate(tenantId);
  const next = Number(row.cost_used_usd || 0) + cost;
  const exceeded = next >= aiConfig.costCap.enforcementCheckpointUsd;
  await db.query(
    `UPDATE tenant_ai_usage
        SET cost_used_usd = ?, quota_exceeded_at = CASE WHEN ? THEN COALESCE(quota_exceeded_at, NOW()) ELSE quota_exceeded_at END
      WHERE tenant_id = ?`,
    [next, exceeded ? 1 : 0, tenantId],
  );
  return cost;
}

module.exports = { getOrCreate, isWithinCap, increment, estimateCostUsd, periodStart };
