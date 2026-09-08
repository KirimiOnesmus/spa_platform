'use strict';

const aiRepo = require('../../repositories/aiToolCall.repository');
const permissionService = require('./permissionService');
const handoffService = require('./handoffService');
const { TOOLS } = require('./toolRegistry');
const { getRuntimeStatus } = require('./orchestrator');
const prompts = require('./prompts/system/release-001');

async function listActivity(ctx) {
  const page = Number(ctx.ctxQuery.page || 1);
  const limit = Number(ctx.ctxQuery.limit || 40);
  const { rows, total } = await aiRepo.listByTenant(ctx.ctxTenantId, { page, limit });
  return { success: true, data: rows, meta: { total, page, limit } };
}

async function listPlatformActivity(ctx) {
  const page = Number(ctx.ctxQuery.page || 1);
  const limit = Number(ctx.ctxQuery.limit || 40);
  const { rows, total } = await aiRepo.listRecent({ page, limit });
  return { success: true, data: rows, meta: { total, page, limit } };
}

async function listPlatformTenants(ctx) {
  const page = Number(ctx.ctxQuery.page || 1);
  const limit = Number(ctx.ctxQuery.limit || 50);
  const { rows, total } = await permissionService.listTenantConfigs({ page, limit });
  return {
    success: true,
    data: rows.map((row) => ({
      tenant_id: row.tenant_id,
      name: row.name,
      status: row.status,
      subscription_plan: row.subscription_plan,
      includes_ai_assistant: Boolean(Number(row.includes_ai_assistant)),
      ai_enabled: Boolean(Number(row.includes_ai_assistant)),
      cost_used_usd: Number(row.cost_used_usd || 0),
      quota_exceeded_at: row.quota_exceeded_at || null,
    })),
    meta: { total, page, limit },
  };
}

async function updateTenantAi() {
  return {
    success: false,
    reason: 'TENANT_NOT_FOUND',
    message: 'AI replies follow the tenant subscription plan, not a separate toggle.',
  };
}

async function getConfig(ctx) {
  const data = await permissionService.getTenantConfig(ctx.ctxTenantId);
  return { success: true, data };
}

async function updateConfig(ctx) {
  const data = await permissionService.updatePublicConfig(ctx.ctxTenantId, {
    greeting: ctx.ctxBody.greeting,
    tone: ctx.ctxBody.tone,
    publicDescription: ctx.ctxBody.publicDescription,
  });
  return { success: true, data };
}

async function listPlatformHandoffs(ctx) {
  const page = Number(ctx.ctxQuery.page || 1);
  const limit = Number(ctx.ctxQuery.limit || 40);
  const status = ctx.ctxQuery.status || undefined;
  const { rows, total } = await handoffService.listRecent({ page, limit, status });
  return { success: true, data: rows, meta: { total, page, limit } };
}

async function getStatus() {
  const runtime = await getRuntimeStatus();
  const prompt = await aiRepo.getActivePrompt().catch(() => null);
  return {
    success: true,
    data: {
      enabled: runtime.enabled,
      provider: runtime.provider,
      engine: runtime.health?.reason === 'ok' ? runtime.provider : 'fallback',
      model: runtime.model,
      models: runtime.models,
      hosted: Boolean(runtime.hosted),
      costCap: runtime.costCap,
      baseUrl: runtime.baseUrl,
      reachable: runtime.reachable,
      modelInstalled: Boolean(runtime.health?.installed),
      reason: runtime.health?.reason || (runtime.reachable ? 'ok' : 'unreachable'),
      detail: runtime.health?.detail || null,
      toolMode: runtime.toolMode,
      agentName: prompt?.agent_name || 'Public salon assistant',
      promptVersion: prompt?.version || prompts.version,
      systemPrompt: prompt?.system_prompt || prompts.SYSTEM_POLICY_V1,
      tools: TOOLS.map((t) => t.name),
    },
  };
}

module.exports = {
  listActivity,
  listPlatformActivity,
  listPlatformTenants,
  listPlatformHandoffs,
  updateTenantAi,
  getConfig,
  updateConfig,
  getStatus,
};
