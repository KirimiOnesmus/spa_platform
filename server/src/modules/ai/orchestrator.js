'use strict';

const aiConfig = require('../../config/ai');
const logger = require('../../utils/logger');
const conversationRepo = require('../../repositories/conversation.repository');
const aiUsage = require('../../repositories/aiUsage.repository');
const { AI_WORKFLOW_STATE } = require('../../config/constants');
const { sanitizeCustomerReply } = require('../../utils/aiGuardrails');
const { createAIProvider } = require('./providers');
const contextService = require('./contextService');
const permissionService = require('./permissionService');
const handoffService = require('./handoffService');
const { executeTool } = require('./toolRegistry');
const {
  fallbackUnderstand,
  sanitizeUnderstanding,
  looksLikeCatalogueList,
  wantsResetConversation,
} = require('./fallbackUnderstand');
const {
  emptyContext,
  parseContext,
  isBookingTrack,
  mergeContext,
  advanceBooking,
} = require('./bookingFlow');
const { resolveHighlightedService, withOfferedServices } = require('./offeredServices');
const { isProductTrack, advanceProduct } = require('./productFlow');

const provider = createAIProvider();

const TRANSACTIONAL_STATES = new Set([
  AI_WORKFLOW_STATE.TIME_SELECTED,
  AI_WORKFLOW_STATE.HOLD_CREATED,
  AI_WORKFLOW_STATE.PAYMENT_PENDING,
  AI_WORKFLOW_STATE.PAYMENT_CONFIRMED,
  AI_WORKFLOW_STATE.BOOKING_CONFIRMED,
  AI_WORKFLOW_STATE.PRODUCT_RESERVED,
]);

const TRANSACTIONAL_INTENTS = new Set([
  'service_booking',
  'availability_check',
  'booking_change',
  'payment_request',
  'payment_status',
]);

function pickModel(workflowState, understanding) {
  if (TRANSACTIONAL_STATES.has(workflowState) || TRANSACTIONAL_INTENTS.has(understanding?.intent)) {
    return aiConfig.models.transactional;
  }
  return aiConfig.models.informational;
}

function usageFrom(result) {
  if (result?._usage) return result._usage;
  if (result?.usage) return result.usage;
  return { inputTokens: 0, outputTokens: 0 };
}

function replyText(result) {
  if (result && typeof result === 'object' && result.content != null) return String(result.content).trim();
  return String(result || '').trim();
}

function isNextStepQuestion(question) {
  return /\b(which service|which branch|what day|what time|which time|clock time|reserve it|mobile number|which product|free times|already taken)\b/i.test(String(question || ''));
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

function draftMinutes() {
  return aiConfig.draftExpiryMinutes;
}

function formatFallbackReply(tenantName, toolResults, understanding, clarify, publicConfig = {}) {
  const question = clarify === undefined ? understanding?.clarify : clarify;
  if (understanding?.intent === 'greeting' && publicConfig.greeting && !catalogueHitCount(toolResults)) {
    const extra = question ? ` ${question}` : '';
    return `${publicConfig.greeting}${extra}`.trim();
  }
  if (question && isNextStepQuestion(question)) return question;
  if (understanding?.intent === 'service_booking' && question) return question;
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
      lines.push(`I held ${data.quantity} ${data.product_name} for ${draftMinutes()} minutes. That is not a paid order.`);
    }
    if (item.name === 'create_booking_hold' && data?.hold_id) {
      lines.push(`I held that slot for ${draftMinutes()} minutes. It is not a booking until payment is verified.`);
    }
    if (item.name === 'generate_checkout_link' && data?.checkout_url) {
      lines.push(`Pay here:\n${data.checkout_url}\n\nI only confirm after the system verifies payment.`);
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

async function understandTurn({ context, userMessage, model, conversation, history }) {
  let fallback = sanitizeUnderstanding(fallbackUnderstand(userMessage), context.allowedTools);
  const previous = parseContext(conversation?.workflow_context);
  const highlighted = resolveHighlightedService({
    userMessage,
    understanding: fallback,
    context: previous,
    history,
  });
  if (
    highlighted?.name
    && !fallback.entities.service
    && !looksLikeCatalogueList(userMessage)
    && !wantsResetConversation(userMessage)
  ) {
    fallback = {
      ...fallback,
      intent: 'service_booking',
      entities: { ...fallback.entities, service: highlighted.name },
      requested_action: fallback.requested_action || 'search_services',
      clarify: null,
    };
  }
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
    return { understanding: fallback, engine: 'fallback', usage: { inputTokens: 0, outputTokens: 0 } };
  }
  try {
    const raw = await provider.understand({
      system: contextService.toUnderstandSystem(),
      user: contextService.toUnderstandUser({ userMessage, context }),
      model,
    });
    return {
      understanding: sanitizeUnderstanding(raw, context.allowedTools),
      engine: aiConfig.provider,
      usage: usageFrom(raw),
    };
  } catch (err) {
    logger.debug({ err }, 'understand() failed; using fallback classifier');
    return {
      understanding: sanitizeUnderstanding(fallbackUnderstand(userMessage), context.allowedTools),
      engine: 'fallback',
      usage: { inputTokens: 0, outputTokens: 0 },
    };
  }
}

async function decideAndRunTools({ ctx, conversation, understanding, userMessage, allowedTools, history = [] }) {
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

  if (isBookingTrack(understanding, merged, userMessage, history)) {
    const stepped = await advanceBooking({
      ctx,
      context: merged,
      understanding,
      userMessage,
      run,
      history,
    });
    return {
      toolResults,
      clarify: stepped.clarify,
      workflowState: stepped.workflowState,
      bookingContext: withOfferedServices(stepped.context, toolResults),
      facts: stepped.facts || { appointmentExists: false, paymentConfirmed: false },
    };
  }

  if (understanding.intent === 'greeting' && !/\b(service|services|price|list|offer|book)\b/i.test(userMessage || '')) {
    const fresh = emptyContext();
    fresh.offeredServices = merged.offeredServices || previous.offeredServices || [];
    return {
      toolResults,
      clarify: understanding.clarify,
      workflowState: AI_WORKFLOW_STATE.NEW,
      bookingContext: fresh,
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
    bookingContext: withOfferedServices(merged, toolResults),
    facts: { appointmentExists: false, paymentConfirmed: false },
  };
}

async function generateTurnReply({
  context, userMessage, understanding, toolResults, engine, clarify, model, useModel = true,
}) {
  const publicConfig = { greeting: context.greeting, tone: context.tone };
  const fallback = formatFallbackReply(context.tenantName, toolResults, understanding, clarify, publicConfig);
  if (isNextStepQuestion(clarify) || (!aiConfig.enabled || !useModel)) {
    return { text: fallback, usage: { inputTokens: 0, outputTokens: 0 }, engine: engine || 'fallback' };
  }

  try {
    const generated = await provider.generateResponse({
      system: contextService.toResponseSystem(),
      user: contextService.toResponseUser({
        userMessage,
        context,
        understanding,
        toolResults,
        clarify,
      }),
      model,
    });
    const text = replyText(generated);
    if (!text) return { text: fallback, usage: usageFrom(generated), engine: engine || aiConfig.provider };
    return { text, usage: usageFrom(generated), engine: aiConfig.provider };
  } catch (err) {
    logger.debug({ err }, 'generateResponse() failed; using tool fallback copy');
    return { text: fallback, usage: { inputTokens: 0, outputTokens: 0 }, engine: 'fallback' };
  }
}

async function runTurn({ tenant, conversation, history = [], userMessage }) {
  if (!aiConfig.enabled || !(await permissionService.isTenantAiEnabled(tenant.tenant_id))) {
    return {
      reply: sanitizeCustomerReply('', {}),
      toolResults: [],
      engine: 'disabled',
    };
  }

  if (!(await aiUsage.isWithinCap(tenant.tenant_id))) {
    try {
      await handoffService.request({
        tenantId: tenant.tenant_id,
        conversationId: conversation.conversation_id,
        reason: 'ai_quota_exceeded',
      });
    } catch (err) {
      logger.warn({ err }, 'Could not hand off after AI quota');
    }
    return {
      reply: 'A team member will continue this chat. The assistant has reached its spend limit for this period.',
      toolResults: [],
      engine: 'quota',
      workflowState: AI_WORKFLOW_STATE.HANDOFF,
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

  const model = pickModel(conversation.workflow_state, null);
  const { understanding, engine, usage: understandUsage } = await understandTurn({
    context,
    userMessage,
    model,
    conversation,
    history,
  });
  const decided = await decideAndRunTools({
    ctx,
    conversation,
    understanding,
    userMessage,
    allowedTools: context.allowedTools,
    history,
  });
  const { toolResults, clarify, bookingContext, facts } = decided;
  const workflowState = decided.workflowState || conversation.workflow_state || AI_WORKFLOW_STATE.NEW;
  const replyModel = pickModel(workflowState, understanding);

  const generated = await generateTurnReply({
    context,
    userMessage,
    understanding,
    toolResults,
    engine,
    clarify,
    model: replyModel,
    useModel: aiConfig.isHosted() || engine === aiConfig.provider,
  });
  const reply = sanitizeCustomerReply(generated.text, facts || { appointmentExists: false, paymentConfirmed: false });

  try {
    await conversationRepo.update(conversation.conversation_id, tenant.tenant_id, {
      current_intent: understanding.intent,
      workflow_state: workflowState,
      workflow_context: JSON.stringify(bookingContext || {}),
    });
  } catch (err) {
    logger.debug({ err }, 'Could not persist conversation workflow state');
  }

  try {
    await aiUsage.increment(tenant.tenant_id, {
      inputTokens: Number(understandUsage?.inputTokens || 0) + Number(generated.usage?.inputTokens || 0),
      outputTokens: Number(understandUsage?.outputTokens || 0) + Number(generated.usage?.outputTokens || 0),
    });
  } catch (err) {
    logger.debug({ err }, 'Could not increment tenant AI usage');
  }

  return {
    reply,
    toolResults,
    engine: generated.engine || engine,
    intent: understanding.intent,
    workflowState,
  };
}

async function getRuntimeStatus() {
  const health = await provider.health();
  return {
    enabled: aiConfig.enabled,
    provider: aiConfig.provider,
    models: aiConfig.models,
    model: aiConfig.models.informational,
    baseUrl: aiConfig.baseUrl,
    toolMode: aiConfig.toolMode,
    hosted: aiConfig.isHosted(),
    costCap: aiConfig.costCap,
    reachable: Boolean(health.ok),
    health,
  };
}

module.exports = { runTurn, getRuntimeStatus, formatFallbackReply };
