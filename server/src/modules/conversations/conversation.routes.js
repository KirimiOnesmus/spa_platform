'use strict';

const { Router } = require('express');
const controller = require('./conversation.controller');
const validator = require('./conversation.validator');
const { asyncHandler } = require('../../middleware/asyncHandler');
const { authenticate } = require('../../middleware/authenticate');
const { managerAndAbove, ownerAndAbove, systemAdminOnly } = require('../../middleware/authorize');
const { requireTenantContext } = require('../../middleware/tenantContext');
const { resolveBranchScope } = require('../../middleware/branchScope');
const { validate } = require('../../middleware/validateRequest');

const router = Router();
const common = [authenticate, requireTenantContext, resolveBranchScope, managerAndAbove];
const owner = [authenticate, requireTenantContext, resolveBranchScope, ownerAndAbove];

router.get('/channels', ...owner, asyncHandler(controller.getChannelConfig));
router.post('/channels/whatsapp', authenticate, requireTenantContext, resolveBranchScope, systemAdminOnly, validate({ body: validator.saveWhatsappBody }), asyncHandler(controller.saveWhatsappChannel));
router.post('/channels/website', ...owner, validate({ body: validator.saveWebsiteBody }), asyncHandler(controller.saveWebsiteChannel));

router.get('/', ...common, validate({ query: validator.listQuery }), asyncHandler(controller.listConversations));
router.get('/:conversationId', ...common, validate({ params: validator.conversationIdParams, query: validator.getConversationQuery }), asyncHandler(controller.getConversation));
router.post('/:conversationId/messages', ...common, validate({ params: validator.conversationIdParams, body: validator.replyBody }), asyncHandler(controller.replyConversation));
router.post('/:conversationId/handoff', ...common, validate({ params: validator.conversationIdParams, body: validator.handoffBody }), asyncHandler(controller.setHandoff));

module.exports = router;
