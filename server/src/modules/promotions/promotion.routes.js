'use strict';

const { Router } = require('express');
const controller = require('./promotion.controller');
const { asyncHandler } = require('../../middleware/asyncHandler');
const validator = require('./promotion.validator');
const { authenticate }    = require('../../middleware/authenticate');
const { managerAndAbove, ownerAndAbove } = require('../../middleware/authorize');
const { requireTenantContext }  = require('../../middleware/tenantContext');
const { resolveBranchScope }    = require('../../middleware/branchScope');
const { validate } = require('../../middleware/validateRequest');

const router = Router();
const common = [authenticate, requireTenantContext, resolveBranchScope];

router.get('/', ...common, managerAndAbove, validate({ query: validator.listPromotionsQuery }), asyncHandler(controller.listPromotions));

router.get('/:promotionId', ...common, managerAndAbove, validate({ params: validator.getPromotionParams }), asyncHandler(controller.getPromotion));

router.get('/:promotionId/stats', ...common, managerAndAbove, validate({ params: validator.getPromotionStatsParams }), asyncHandler(controller.getPromotionStats));

router.post('/', ...common, ownerAndAbove, validate({ body: validator.createPromotionBody }), asyncHandler(controller.createPromotion));

router.patch('/:promotionId', ...common, ownerAndAbove, validate({ params: validator.updatePromotionParams, body: validator.updatePromotionBody }), asyncHandler(controller.updatePromotion));

router.post('/validate', ...common, managerAndAbove, validate({ body: validator.validatePromotionBody }), asyncHandler(controller.validatePromotion));

module.exports = router;
