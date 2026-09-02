'use strict';

const { Router } = require('express');
const controller = require('./bookingHold.controller');
const validator = require('./bookingHold.validator');
const { asyncHandler } = require('../../middleware/asyncHandler');
const { authenticate } = require('../../middleware/authenticate');
const { managerAndAbove } = require('../../middleware/authorize');
const { requireTenantContext } = require('../../middleware/tenantContext');
const { resolveBranchScope } = require('../../middleware/branchScope');
const { validate } = require('../../middleware/validateRequest');

const router = Router();
const common = [authenticate, requireTenantContext, resolveBranchScope, managerAndAbove];

router.get('/', ...common, validate({ query: validator.listHoldsQuery }), asyncHandler(controller.listHolds));
router.post('/', ...common, validate({ body: validator.createHoldBody }), asyncHandler(controller.createHold));
router.get('/:holdId', ...common, validate({ params: validator.holdIdParams }), asyncHandler(controller.getHold));
router.post('/:holdId/release', ...common, validate({ params: validator.holdIdParams }), asyncHandler(controller.releaseHold));
router.post('/:holdId/stk', ...common, validate({ params: validator.holdIdParams, body: validator.stkBody }), asyncHandler(controller.startStk));
router.get('/:holdId/payment', ...common, validate({ params: validator.holdIdParams }), asyncHandler(controller.getPayment));

module.exports = router;
