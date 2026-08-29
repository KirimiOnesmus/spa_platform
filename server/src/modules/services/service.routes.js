'use strict';

const { Router } = require('express');
const controller = require('./service.controller');
const { asyncHandler } = require('../../middleware/asyncHandler');
const validator = require('./service.validator');
const { authenticate }    = require('../../middleware/authenticate');
const { managerAndAbove, tenantStaff } = require('../../middleware/authorize');
const { requireTenantContext }  = require('../../middleware/tenantContext');
const { resolveBranchScope } = require('../../middleware/branchScope');
const { validate } = require('../../middleware/validateRequest');

const router = Router();
const common = [authenticate, requireTenantContext, resolveBranchScope];

router.get('/categories', ...common, tenantStaff, asyncHandler(controller.listCategories));

router.post('/categories', ...common, managerAndAbove, validate({ body: validator.createCategoryBody }), asyncHandler(controller.createCategory));

router.get('/', ...common, tenantStaff, validate({ query: validator.listServicesQuery }), asyncHandler(controller.listServices));

router.get('/branch/:branchId', ...common, tenantStaff, asyncHandler(controller.listServicesByBranch));

router.get('/:serviceId', ...common, tenantStaff, validate({ params: validator.getServiceParams }), asyncHandler(controller.getService));

router.post('/', ...common, managerAndAbove, validate({ body: validator.createServiceBody }), asyncHandler(controller.createService));

router.patch('/:serviceId', ...common, managerAndAbove, validate({ params: validator.updateServiceParams, body: validator.updateServiceBody }), asyncHandler(controller.updateService));

router.post('/:serviceId/branches/:branchId', ...common, managerAndAbove, validate({ params: validator.assignServiceToBranchParams, body: validator.assignServiceToBranchBody }), asyncHandler(controller.assignServiceToBranch));

router.delete('/:serviceId/branches/:branchId', ...common, managerAndAbove, asyncHandler(controller.removeServiceFromBranch));

module.exports = router;
