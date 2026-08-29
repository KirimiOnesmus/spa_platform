'use strict';

const { Router } = require('express');
const controller = require('./package.controller');
const { asyncHandler } = require('../../middleware/asyncHandler');
const validator = require('./package.validator');
const { authenticate }    = require('../../middleware/authenticate');
const { managerAndAbove, tenantStaff } = require('../../middleware/authorize');
const { requireTenantContext }  = require('../../middleware/tenantContext');
const { resolveBranchScope } = require('../../middleware/branchScope');
const { validate } = require('../../middleware/validateRequest');

const router = Router();
const common = [authenticate, requireTenantContext, resolveBranchScope];

router.get('/', ...common, managerAndAbove, validate({ query: validator.listInquiriesQuery }), asyncHandler(controller.listInquiries));

router.get('/:inquiryId', ...common, tenantStaff, validate({ params: validator.getInquiryParams }), asyncHandler(controller.getInquiry));

router.post('/', ...common, tenantStaff, validate({ body: validator.createInquiryBody }), asyncHandler(controller.createInquiry));

router.post('/:inquiryId/quote', ...common, managerAndAbove, validate({ params: validator.quoteInquiryParams, body: validator.quoteInquiryBody }), asyncHandler(controller.quoteInquiry));

router.post('/:inquiryId/auto-quote', ...common, managerAndAbove, validate({ params: validator.autoQuoteInquiryParams, body: validator.autoQuoteInquiryBody }), asyncHandler(controller.autoQuoteInquiry));

router.patch('/:inquiryId/status', ...common, managerAndAbove, validate({ params: validator.updateInquiryStatusParams, body: validator.updateInquiryStatusBody }), asyncHandler(controller.updateInquiryStatus));

router.patch('/:inquiryId/assign', ...common, managerAndAbove, validate({ params: validator.assignInquiryParams, body: validator.assignInquiryBody }), asyncHandler(controller.assignInquiry));

module.exports = router;
