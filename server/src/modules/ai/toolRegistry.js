'use strict';

const permissionService = require('./permissionService');
const { stripUntrustedScope, isBlockedTool } = require('./aiRules');
const aiRepo = require('../../repositories/aiToolCall.repository');
const logger = require('../../utils/logger');
const { AI_FIRST_TOOLS, AI_TOOL_STATUS } = require('../../config/constants');
const { summarizeToolInput, summarizeToolResult } = require('../../utils/aiGuardrails');
const serviceTools = require('./tools/service.tools');
const branchTools = require('./tools/branch.tools');
const staffTools = require('./tools/staff.tools');
const bookingTools = require('./tools/booking.tools');
const paymentTools = require('./tools/payment.tools');
const productTools = require('./tools/product.tools');
const handoffTools = require('./tools/handoff.tools');

const HANDLERS = {
  ...serviceTools,
  ...branchTools,
  ...staffTools,
  ...bookingTools,
  ...paymentTools,
  ...productTools,
  ...handoffTools,
};

const TOOLS = [
  { name: 'search_services', description: 'Search publicly available tenant services and prices.' },
  { name: 'get_service_details', description: 'Public details for one service in this salon.' },
  { name: 'get_branch_information', description: 'Public branches and contact details for this salon.' },
  { name: 'check_staff_availability', description: 'Live staff availability for a slot. Does not book.' },
  { name: 'check_service_availability', description: 'Whether qualified staff are free at a clock time, or list free times for a day and nearby days. Does not book.' },
  { name: 'create_booking_hold', description: 'Create a short-lived hold. This is not a confirmed booking.' },
  { name: 'get_booking_hold', description: 'Read a hold that belongs to this salon.' },
  { name: 'release_booking_hold', description: 'Release an unpaid hold in this salon.' },
  { name: 'calculate_deposit', description: 'Quote the hold deposit from live pricing. Does not charge.' },
  { name: 'generate_checkout_link', description: 'Mint a short-lived checkout URL. Does not charge or start STK.' },
  { name: 'check_payment_status', description: 'Read live hold payment and appointment status from the backend.' },
  { name: 'get_payment_status', description: 'Alias of check_payment_status. Read-only payment follow-up.' },
  { name: 'search_products', description: 'Search publicly listed retail products and live available quantity.' },
  { name: 'check_product_inventory', description: 'Live available stock for one product. Does not sell.' },
  { name: 'create_product_reservation', description: 'Hold product quantity for a short window. This is not a paid order.' },
  { name: 'get_order_status', description: 'Read this customer orders only. Empty if the chat has no identity.' },
  { name: 'request_human_handoff', description: 'Stop AI replies and ask a staff member to take over.' },
];

async function executeTool(name, ctx, args) {
  if (isBlockedTool(name) || !HANDLERS[name]) {
    return { error: `Unknown or blocked tool: ${name}`, status: AI_TOOL_STATUS.DENIED };
  }
  const allowed = await permissionService.isAllowed(ctx.tenantId, name);
  if (!allowed) {
    return { error: `Tool is not enabled: ${name}`, status: AI_TOOL_STATUS.DENIED };
  }
  const started = Date.now();
  let result;
  try {
    result = await HANDLERS[name](ctx, stripUntrustedScope(args));
  } catch (err) {
    result = { error: err.message || 'Tool failed', status: AI_TOOL_STATUS.ERROR };
  }
  const status = result.status || (result.error ? AI_TOOL_STATUS.ERROR : AI_TOOL_STATUS.OK);
  try {
    await aiRepo.recordToolCall({
      tenantId: ctx.tenantId,
      conversationId: ctx.conversationId,
      tenantCustomerId: ctx.tenantCustomerId,
      toolName: name,
      inputSummary: summarizeToolInput(name, stripUntrustedScope(args)),
      resultSummary: summarizeToolResult(name, result),
      status,
      latencyMs: Date.now() - started,
    });
  } catch (err) {
    logger.warn({ err, name }, 'Failed to record AI tool call');
  }
  return result;
}

module.exports = {
  TOOLS,
  FIRST_TOOLS: AI_FIRST_TOOLS,
  HANDLERS,
  stripUntrustedScope,
  executeTool,
};
