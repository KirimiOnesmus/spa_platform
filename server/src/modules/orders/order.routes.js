'use strict';

const { Router } = require('express');
const controller = require('./order.controller');
const { asyncHandler } = require('../../middleware/asyncHandler');
const validator = require('./order.validator');
const { authenticate }    = require('../../middleware/authenticate');
const { tenantStaff, dispatchAndAbove } = require('../../middleware/authorize');
const { requireTenantContext }  = require('../../middleware/tenantContext');
const { resolveBranchScope } = require('../../middleware/branchScope');
const { validate } = require('../../middleware/validateRequest');

const router = Router();
const common = [authenticate, requireTenantContext, resolveBranchScope];

router.get('/', ...common, tenantStaff, validate({ query: validator.listOrdersQuery }), asyncHandler(controller.listOrders));

router.get('/:orderId', ...common, tenantStaff, validate({ params: validator.getOrderParams }), asyncHandler(controller.getOrder));

router.post('/', ...common, tenantStaff, validate({ body: validator.createOrderBody }), asyncHandler(controller.createOrder));

router.patch('/:orderId/status', ...common, dispatchAndAbove, validate({ params: validator.updateOrderStatusParams, body: validator.updateOrderStatusBody }), asyncHandler(controller.updateOrderStatus));

module.exports = router;
