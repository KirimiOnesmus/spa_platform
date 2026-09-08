'use strict';

const { Router } = require('express');
const controller = require('./notification.controller');
const { asyncHandler } = require('../../middleware/asyncHandler');
const validator = require('./notification.validator');
const { authenticate }    = require('../../middleware/authenticate');
const { managerAndAbove, ownerAndAbove, tenantStaff, systemAdminOnly } = require('../../middleware/authorize');
const { requireTenantContext }  = require('../../middleware/tenantContext');
const { resolveBranchScope }    = require('../../middleware/branchScope');
const { validate } = require('../../middleware/validateRequest');

const router = Router();
const common = [authenticate, requireTenantContext, resolveBranchScope];

router.get('/history', ...common, managerAndAbove, validate({ query: validator.listHistoryQuery }), asyncHandler(controller.listHistory));

router.get('/templates', ...common, managerAndAbove, asyncHandler(controller.listTemplates));

router.get('/templates/:templateId', ...common, managerAndAbove, validate({ params: validator.getTemplateParams }), asyncHandler(controller.getTemplate));

router.post('/templates', ...common, ownerAndAbove, validate({ body: validator.createTemplateBody }), asyncHandler(controller.createTemplate));

router.patch('/templates/:templateId', ...common, ownerAndAbove, validate({ params: validator.updateTemplateParams, body: validator.updateTemplateBody }), asyncHandler(controller.updateTemplate));

router.post('/credentials/sms', ...common, ownerAndAbove, validate({ body: validator.saveSmsCredentialsBody }), asyncHandler(controller.saveSmsCredentials));

router.post('/credentials/email', ...common, systemAdminOnly, validate({ body: validator.saveEmailCredentialsBody }), asyncHandler(controller.saveEmailCredentials));

router.get('/credentials', ...common, ownerAndAbove, asyncHandler(controller.getCredentials));

router.get('/inbox', ...common, tenantStaff, validate({ query: validator.listInboxQuery }), asyncHandler(controller.listInbox));
router.post('/inbox', ...common, managerAndAbove, validate({ body: validator.composeInboxBody }), asyncHandler(controller.composeInbox));
router.post('/inbox/:messageId/read', ...common, tenantStaff, validate({ params: validator.inboxMessageParams }), asyncHandler(controller.markInboxRead));

module.exports = router;
