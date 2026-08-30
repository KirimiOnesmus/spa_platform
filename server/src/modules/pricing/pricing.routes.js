'use strict';

const { Router } = require('express');
const controller = require('./pricing.controller');
const { asyncHandler } = require('../../middleware/asyncHandler');
const validator = require('./pricing.validator');
const { authenticate }    = require('../../middleware/authenticate');
const { managerAndAbove, ownerAndAbove } = require('../../middleware/authorize');
const { requireTenantContext }  = require('../../middleware/tenantContext');
const { resolveBranchScope }    = require('../../middleware/branchScope');
const { validate } = require('../../middleware/validateRequest');

const router = Router();
const common = [authenticate, requireTenantContext, resolveBranchScope];

router.get('/', ...common, managerAndAbove, validate({ query: validator.listRulesQuery }), asyncHandler(controller.listRules));

// Must precede '/:ruleId' — Express matches in registration order and would
// otherwise bind 'preview' as a rule ID.
router.get('/preview/service', ...common, managerAndAbove, validate({ query: validator.previewServiceQuery }), asyncHandler(controller.previewService));

router.get('/:ruleId', ...common, managerAndAbove, validate({ params: validator.getRuleParams }), asyncHandler(controller.getRule));

router.post('/', ...common, ownerAndAbove, validate({ body: validator.createRuleBody }), asyncHandler(controller.createRule));

router.patch('/:ruleId', ...common, ownerAndAbove, validate({ params: validator.updateRuleParams, body: validator.updateRuleBody }), asyncHandler(controller.updateRule));

router.delete('/:ruleId', ...common, ownerAndAbove, validate({ params: validator.removeRuleParams }), asyncHandler(controller.removeRule));

module.exports = router;
