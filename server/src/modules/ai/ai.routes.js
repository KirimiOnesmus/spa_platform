'use strict';

const { Router } = require('express');
const Joi = require('joi');
const controller = require('./ai.controller');
const { asyncHandler } = require('../../middleware/asyncHandler');
const { authenticate } = require('../../middleware/authenticate');
const { managerAndAbove, systemAdminOnly } = require('../../middleware/authorize');
const { requireTenantContext } = require('../../middleware/tenantContext');
const { resolveBranchScope } = require('../../middleware/branchScope');
const { validate } = require('../../middleware/validateRequest');

const router = Router();
const tenant = [authenticate, requireTenantContext, resolveBranchScope, managerAndAbove];

const activityQuery = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(40),
});

const tenantAiConfig = Joi.object({
  greeting: Joi.string().trim().max(500).allow('', null),
  tone: Joi.string().valid('friendly', 'professional', 'brief').allow('', null),
  publicDescription: Joi.string().trim().max(2000).allow('', null),
}).min(1);

router.get('/activity', ...tenant, validate({ query: activityQuery }), asyncHandler(controller.listActivity));
router.get('/status', ...tenant, asyncHandler(controller.getStatus));
router.get('/config', ...tenant, asyncHandler(controller.getConfig));
router.patch('/config', ...tenant, validate({ body: tenantAiConfig }), asyncHandler(controller.updateConfig));
router.get('/platform/status', authenticate, systemAdminOnly, asyncHandler(controller.getStatus));
router.get('/platform/activity', authenticate, systemAdminOnly, validate({ query: activityQuery }), asyncHandler(controller.listPlatformActivity));
router.get('/platform/tenants', authenticate, systemAdminOnly, validate({ query: activityQuery }), asyncHandler(controller.listPlatformTenants));
router.get(
  '/platform/handoffs',
  authenticate,
  systemAdminOnly,
  validate({
    query: activityQuery.keys({
      status: Joi.string().valid('pending', 'assigned', 'active', 'resolved').optional(),
    }),
  }),
  asyncHandler(controller.listPlatformHandoffs),
);
router.patch(
  '/platform/tenants/:tenantId',
  authenticate,
  systemAdminOnly,
  validate({
    params: Joi.object({ tenantId: Joi.string().uuid().required() }),
    body: Joi.object({ aiEnabled: Joi.boolean().required() }),
  }),
  asyncHandler(controller.updateTenantAi),
);

module.exports = router;
