'use strict';

const handoffService = require('../handoffService');
const { fail, ok } = require('./result');

async function request_human_handoff(ctx, args = {}) {
  if (!ctx.conversationId) return fail('conversation is required');
  const data = await handoffService.request({
    tenantId: ctx.tenantId,
    conversationId: ctx.conversationId,
    reason: args.reason || 'ai_requested',
  });
  return ok(data);
}

module.exports = { request_human_handoff };
