'use strict';

const { Router } = require('express');
const controller = require('./customer.controller');
const { asyncHandler } = require('../../middleware/asyncHandler');
const validator = require('./customer.validator');
const { authenticate }    = require('../../middleware/authenticate');
const { managerAndAbove, tenantStaff, ownerAndAbove } = require('../../middleware/authorize');
const { requireTenantContext }  = require('../../middleware/tenantContext');
const { resolveBranchScope }    = require('../../middleware/branchScope');
const { validate } = require('../../middleware/validateRequest');

const router = Router();
const common = [authenticate, requireTenantContext, resolveBranchScope];

router.get('/', ...common, tenantStaff, validate({ query: validator.listCustomersQuery }), asyncHandler(controller.listCustomers));

router.get('/:tenantCustomerId', ...common, tenantStaff, validate({ params: validator.getCustomerParams }), asyncHandler(controller.getCustomer));

router.get('/:tenantCustomerId/history', ...common, tenantStaff, validate({ params: validator.getCustomerHistoryParams, query: validator.getCustomerHistoryQuery }), asyncHandler(controller.getCustomerHistory));

router.post('/', ...common, tenantStaff, validate({ body: validator.createCustomerBody }), asyncHandler(controller.createCustomer));

router.patch('/:tenantCustomerId', ...common, managerAndAbove, validate({ params: validator.updateCustomerParams, body: validator.updateCustomerBody }), asyncHandler(controller.updateCustomer));

router.post('/:tenantCustomerId/reward', ...common, ownerAndAbove, validate({ params: validator.getCustomerParams, body: validator.rewardCustomerBody }), asyncHandler(controller.rewardCustomer));

module.exports = router;
