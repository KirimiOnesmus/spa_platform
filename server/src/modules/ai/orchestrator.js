'use strict';

const env = require('../../config/env');
const logger = require('../../utils/logger');
const conversationRepo = require('../../repositories/conversation.repository');
const { AI_WORKFLOW_STATE } = require('../../config/constants');
const { sanitizeCustomerReply } = require('../../utils/aiGuardrails');
const { createAIProvider } = require('./providers');
const contextService = require('./contextService');
const permissionService = require('./permissionService');
const { executeTool } = require('./toolRegistry');
const {
  fallbackUnderstand,
  sanitizeUnderstanding,
} = require('./fallbackUnderstand');
const {
  parseContext,
  isBookingTrack,
  mergeContext,
  advanceBooking,
} = require('./bookingFlow');
const { isProductTrack, advanceProduct } = require('./productFlow');

const provider = createAIProvider();

function isNextStepQuestion(question) {
  return /\b(which service|which branch|what day|what time|clock time|reserve it|mobile number|which product)\b/i.test(String(question || ''));
}

function catalogueHitCount(toolResults) {
  return (toolResults || []).reduce((count, item) => {
    if (!item?.result || item.result.error) return count;
    if (item.name !== 'search_services' && item.name !== 'search_products' && item.name !== 'get_branch_information') {
      return count;
    }
    return count + (Array.isArray(item.result.data) ? item.result.data.length : 0);
  }, 0);
}

function formatFallbackReply(tenantName, toolResults, understanding, clarify, publicConfig = {}) {
  const question = clarify === undefined ? understanding?.clarify : clarify;
  if (understanding?.intent === 'greeting' && publicConfig.greeting && !catalogueHitCount(toolResults)) {
    const extra = question ? ` ${question}` : '';
    return `${publicConfig.greeting}${extra}`.trim();
  }
  if (question && isNextStepQuestion(question)) return question;
  if (question && !catalogueHitCount(toolResults)) return question;

  const lines = [];
  for (const item of toolResults) {
    if (!item.result || item.result.error) {
      lines.push(item.result?.error || `${item.name} could not complete.`);
      continue;
    }
    const data = item.result.data;
    if (item.name === 'request_human_handoff') {
      lines.push('A team member will take this chat.');
    }
    if (item.name === 'get_branch_information' && Array.isArray(data)) {
      const names = data.map((b) => b.name).filter(Boolean);
      if (names.length) lines.push(`Branches: ${names.join(', ')}.`);
    }
    if (item.name === 'search_services' && Array.isArray(data)) {
      const names = data.slice(0, 12).map((s) => {
        const price = s.base_price != null ? `KES ${Number(s.base_price).toLocaleString()}` : '';
        return price ? `${s.name} (${price})` : s.name;
      });
      if (names.length) lines.push(`We offer: ${names.join('; ')}.`);
      else lines.push('No public services are listed yet.');
    }
    if (item.name === 'get_service_details' && data?.name) {
      const price = data.base_price != null ? `KES ${Number(data.base_price).toLocaleString()}` : '';
      lines.push(`${data.name} is ${data.duration_minutes || ''} minutes${price ? `, ${price}` : ''}.`);
    }
    if (item.name === 'search_products' && Array.isArray(data)) {
      const names = data.slice(0, 8).map((p) => {
        const price = p.unit_price != null ? ` (KES ${Number(p.unit_price).toLocaleString()})` : '';
        const stock = Number.isFinite(Number(p.available)) ? `, ${p.available} available` : '';
        return `${p.name}${price}${stock}`;
      });
      if (names.length) lines.push(`Products: ${names.join('; ')}.`);
      else lines.push('No public products are listed yet.');
    }
    if (item.name === 'check_product_inventory' && data?.name) {
      lines.push(`${data.name} has ${data.available} available${data.unit_price != null ? `, KES ${Number(data.unit_price).toLocaleString()}` : ''}.`);
    }
    if (item.name === 'create_product_reservation' && data?.reservation_id) {
      lines.push(`I held ${data.quantity} ${data.product_name} for 10 minutes. That is not a paid order.`);
    }
    if (item.name === 'create_booking_hold' && data?.hold_id) {
      lines.push('I held that slot for 10 minutes. It is not a booking until payment is verified.');
    }
    if (item.name === 'get_order_status') {
      const orders = data?.orders || (data?.order_id ? [data] : []);
      if (!orders.length) lines.push(data?.note || 'I do not have an order for this customer.');
      else {
        const latest = orders[0];
        lines.push(`Latest order status: ${latest.status}. Total KES ${Number(latest.total_amount || 0).toLocaleString()}.`);
      }
    }
  }
  if (question) lines.push(question);
  if (!lines.length) {
    lines.push(`${tenantName || 'The salon'} can help with services, products, and times. Tell me what you need.`);
  }
  return lines.join(' ');
}

async function understandTurn({ context, userMessage }) {
  const fallback = sanitizeUnderstanding(fallbackUnderstand(userMessage), context.allowedTools);
  const booking = context.booking || {};
  const inFlight = Boolean(
    booking.service
    || booking.hold_id
    || booking.awaiting_hold_confirm
    || booking.missing
    || (context.workflowState && context.workflowState !== 'NEW' && context.workflowState !== 'DISCOVERY'),
  );
  const phoneOnly = Boolean(fallback.entities?.phone) && !fallback.entities?.service;
  if (
    (fallback.intent === 'service_information' && !fallback.entities.service)
    || fallback.intent === 'business_information'
    || fallback.intent === 'service_booking'
    || fallback.intent === 'human_handoff'
    || phoneOnly
    || inFlight
  ) {
    return { understanding: fallback, engine: 'fallback' };
  }
  try {
    const raw = await provider.understand({
      system: contextService.toUnderstandSystem(),
      user: contextService.toUnderstandUser({ userMessage, context }),
    });
    return { understanding: sanitizeUnderstanding(raw, context.allowedTools), engine: 'local' };
  } catch (err) {
    logger.debug({ err }, 'Local understand() failed; using fallback classifier');
    return {
      understanding: sanitizeUnderstanding(fallbackUnderstand(userMessage), context.allowedTools),
      engine: 'fallback',
    };
  }
}

async function decideAndRunTools({ ctx, conversation, understanding, userMessage, allowedTools }) {
  const allowed = new Set(allowedTools);
  const toolResults = [];

  async function run(name, args) {
    if (!allowed.has(name)) return { error: `Tool is not enabled: ${name}`, status: 'denied' };
    const result = await executeTool(name, ctx, args);
    toolResults.push({ name, result });
    return result;
  }

  if (understanding.intent === 'human_handoff' || understanding.requested_action === 'request_human_handoff') {
    await run('request_human_handoff', { reason: 'customer_or_model_requested' });
    return {
      toolResults,
      clarify: null,
      workflowState: AI_WORKFLOW_STATE.HANDOFF,
      bookingContext: parseContext(conversation.workflow_context),
      facts: { appointmentExists: false, paymentConfirmed: false },
    };
  }

  const previous = parseContext(conversation.workflow_context);
  const merged = mergeContext(previous, understanding, userMessage);

  if (isProductTrack(understanding, merged) && !merged.holdId && !merged.awaitingHoldConfirm) {
    const stepped = await advanceProduct({
      ctx,
      context: merged,
      understanding,
      userMessage,
      run,
    });
    return {
      toolResults,
      clarify: stepped.clarify,
      workflowState: stepped.workflowState,
      bookingContext: stepped.context,
      facts: stepped.facts || { appointmentExists: false, paymentConfirmed: false },
    };
  }

  if (isBookingTrack(understanding, merged, userMessage)) {
    const stepped = await advanceBooking({
      ctx,
      context: merged,
      understanding,
      userMessage,
      run,
    });
    return {
      toolResults,
      clarify: stepped.clarify,
      workflowState: stepped.workflowState,
      bookingContext: stepped.context,
      facts: stepped.facts || { appointmentExists: false, paymentConfirmed: false },
    };
  }

  if (understanding.intent === 'greeting' && !/\b(service|services|price|list|offer|book)\b/i.test(userMessage || '')) {
    return {
      toolResults,
      clarify: understanding.clarify,
      workflowState: conversation.workflow_state || AI_WORKFLOW_STATE.NEW,
      bookingContext: merged,
      facts: { appointmentExists: false, paymentConfirmed: false },
    };
  }

  if (understanding.intent === 'business_information' || understanding.requested_action === 'get_branch_information') {
    await run('get_branch_information', {});
  } else if (understanding.requested_action === 'get_service_details' && merged.serviceId) {
    await run('get_service_details', { serviceId: merged.serviceId });
  } else {
    await run('search_services', { query: understanding.entities?.service || '' });
  }

  return {
    toolResults,
    clarify: understanding.clarify,
    workflowState: understanding.intent === 'greeting' ? (conversation.workflow_state || AI_WORKFLOW_STATE.NEW) : AI_WORKFLOW_STATE.DISCOVERY,
    bookingContext: merged,
    facts: { appointmentExists: false, paymentConfirmed: false },
  };
}

async function generateTurnReply({ context, userMessage, understanding, toolResults, engine, clarify }) {
  const publicConfig = { greeting: context.greeting, tone: context.tone };
  return formatFallbackReply(context.tenantName, toolResults, understanding, clarify, publicConfig);
}

async function runTurn({ tenant, conversation, history = [], userMessage }) {
  if (!env.ai.enabled || !(await permissionService.isTenantAiEnabled(tenant.tenant_id))) {
    return {
      reply: sanitizeCustomerReply('', {}),
      toolResults: [],
      engine: 'disabled',
    };
  }

  const context = await contextService.build({ tenant, conversation, history });
  const ctx = {
    tenantId: tenant.tenant_id,
    conversationId: conversation.conversation_id,
    tenantCustomerId: conversation.tenant_customer_id,
    displayName: conversation.display_name,
    channel: conversation.channel,
    channelIdentifier: conversation.channel_identifier,
  };

  const { understanding, engine } = await understandTurn({ context, userMessage });
  const decided = await decideAndRunTools({
    ctx,
    conversation,
    understanding,
    userMessage,
    allowedTools: context.allowedTools,
  });
  const { toolResults, clarify, bookingContext, facts } = decided;
  const workflowState = decided.workflowState || conversation.workflow_state || AI_WORKFLOW_STATE.NEW;

  const rawReply = await generateTurnReply({
    context,
    userMessage,
    understanding,
    toolResults,
    engine,
    clarify,
  });
  const reply = sanitizeCustomerReply(rawReply, facts || { appointmentExists: false, paymentConfirmed: false });

  try {
    await conversationRepo.update(conversation.conversation_id, tenant.tenant_id, {
      current_intent: understanding.intent,
      workflow_state: workflowState,
      workflow_context: JSON.stringify(bookingContext || {}),
    });
  } catch (err) {
    logger.debug({ err }, 'Could not persist conversation workflow state');
  }

  return {
    reply,
    toolResults,
    engine,
    intent: understanding.intent,
    workflowState,
  };
}

async function getRuntimeStatus() {
  const health = await provider.health();
  return {
    enabled: env.ai.enabled,
    provider: env.ai.provider,
    model: env.ai.model,
    baseUrl: env.ai.baseUrl,
    toolMode: env.ai.toolMode,
    reachable: Boolean(health.ok),
    health,
  };
}

module.exports = { runTurn, getRuntimeStatus, formatFallbackReply };
