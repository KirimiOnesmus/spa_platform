'use strict';

const permissionService = require('./permissionService');
const prompts = require('./prompts/system/release-001');

function parseBookingSnapshot(raw) {
  if (!raw) return null;
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return {
      service: parsed.serviceName || null,
      branch: parsed.branchName || null,
      date: parsed.date || null,
      time: parsed.time || null,
      awaiting_hold_confirm: Boolean(parsed.awaitingHoldConfirm),
      hold_id: parsed.holdId ? 'set' : null,
      product: parsed.productName || null,
      product_available: parsed.availableQty ?? null,
      reservation_id: parsed.reservationId ? 'set' : null,
      missing: parsed.missing || null,
      offered: Array.isArray(parsed.offeredServices)
        ? parsed.offeredServices.map((row) => row.name).filter(Boolean)
        : [],
    };
  } catch {
    return null;
  }
}

function recentTurns(history = [], limit = 8) {
  return (history || []).slice(-limit).map((row) => ({
    sender: row.sender_type,
    body: String(row.body || '').slice(0, 400),
  }));
}

async function build({ tenant, conversation, history = [] }) {
  const [allowedTools, publicConfig] = await Promise.all([
    permissionService.listAllowed(tenant.tenant_id),
    permissionService.getTenantConfig(tenant.tenant_id),
  ]);
  return {
    tenantId: tenant.tenant_id,
    tenantName: tenant.name,
    timezone: tenant.default_timezone || 'Africa/Nairobi',
    conversationId: conversation.conversation_id,
    tenantCustomerId: conversation.tenant_customer_id || null,
    channel: conversation.channel,
    channelIdentifier: conversation.channel_identifier,
    displayName: conversation.display_name,
    workflowState: conversation.workflow_state || 'NEW',
    currentIntent: conversation.current_intent || null,
    booking: parseBookingSnapshot(conversation.workflow_context),
    greeting: publicConfig.greeting,
    tone: publicConfig.tone,
    publicDescription: publicConfig.publicDescription,
    allowedTools,
    recentTurns: recentTurns(history),
    policyVersion: prompts.version,
  };
}

function toUnderstandUser({ userMessage, context }) {
  return JSON.stringify({
    salon: context.tenantName,
    timezone: context.timezone,
    workflow_state: context.workflowState,
    booking: context.booking,
    public: {
      greeting: context.greeting || null,
      tone: context.tone || null,
      description: context.publicDescription || null,
    },
    allowed_tools: context.allowedTools,
    recent_turns: context.recentTurns,
    offered_services: context.booking?.offered || [],
    customer_message: userMessage,
  });
}

function toUnderstandSystem() {
  return [
    prompts.SYSTEM_POLICY_V1,
    prompts.SECURITY_POLICY_V1,
    prompts.UNDERSTAND_INSTRUCTIONS_V1,
  ].join('\n');
}

function toResponseSystem() {
  return [
    prompts.SYSTEM_POLICY_V1,
    prompts.SECURITY_POLICY_V1,
    prompts.RESPONSE_INSTRUCTIONS_V1,
  ].join('\n');
}

function toResponseUser({ userMessage, context, understanding, toolResults, clarify }) {
  return JSON.stringify({
    salon: context.tenantName,
    workflow_state: context.workflowState,
    booking: context.booking,
    public: {
      greeting: context.greeting || null,
      tone: context.tone || null,
      description: context.publicDescription || null,
    },
    intent: understanding?.intent || null,
    next_question: clarify || null,
    customer_message: userMessage,
    tool_results: toolResults,
  });
}

module.exports = {
  build,
  toUnderstandUser,
  toUnderstandSystem,
  toResponseSystem,
  toResponseUser,
};
