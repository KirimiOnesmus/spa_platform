'use strict';

const conversationService = require('./conversation.service');
const { auditLog } = require('../../middleware/auditLogger');
const response = require('../../utils/response');

const FAILURE = {
  CONVERSATION_NOT_FOUND: (res) => response.notFound(res, 'Conversation not found'),
  MESSAGE_REQUIRED:       (res) => response.badRequest(res, 'Message body is required'),
  WHATSAPP_SEND_FAILED:   (res) => response.badRequest(res, 'Could not send the WhatsApp reply'),
};

function sendFailure(res, result) {
  const handler = FAILURE[result.reason];
  if (!handler) throw new Error(`Unknown conversation failure: ${result.reason}`);
  return handler(res, result);
}

function ctx(req) {
  return {
    ctxTenantId:     req.tenant?.tenantId,
    ctxUserId:       req.user?.userId,
    ctxRole:         req.user?.role,
    ctxUserBranches: req.userBranches,
    ctxParams:       req.params,
    ctxQuery:        req.query,
    ctxBody:         req.body,
  };
}

async function handle(req, res, fn, { created = false, paginated = false } = {}) {
  const result = await fn(ctx(req));
  if (!result.success) return sendFailure(res, result);
  if (result.audit) auditLog({ req, ...result.audit });
  if (paginated) return response.paginated(res, result.data, result.meta);
  return created ? response.created(res, result.data) : response.success(res, result.data);
}

module.exports = {
  listConversations: (req, res) => handle(req, res, conversationService.listConversations, { paginated: true }),
  getConversation:   (req, res) => handle(req, res, conversationService.getConversation),
  replyConversation: (req, res) => handle(req, res, conversationService.replyConversation, { created: true }),
  setHandoff:        (req, res) => handle(req, res, conversationService.setHandoff),
  getChannelConfig:  (req, res) => handle(req, res, conversationService.getChannelConfig),
  saveWhatsappChannel: (req, res) => handle(req, res, conversationService.saveWhatsappChannel),
  saveWebsiteChannel:  (req, res) => handle(req, res, conversationService.saveWebsiteChannel),
};
