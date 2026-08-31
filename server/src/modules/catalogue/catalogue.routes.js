'use strict';

const { Router } = require('express');
const controller = require('./catalogue.controller');
const validator = require('./catalogue.validator');
const { asyncHandler } = require('../../middleware/asyncHandler');
const { authenticate } = require('../../middleware/authenticate');
const { managerAndAbove, tenantStaff } = require('../../middleware/authorize');
const { requireTenantContext } = require('../../middleware/tenantContext');
const { resolveBranchScope } = require('../../middleware/branchScope');
const { validate } = require('../../middleware/validateRequest');

const router = Router();
const common = [authenticate, requireTenantContext, resolveBranchScope];

router.get('/', ...common, tenantStaff, validate({ query: validator.listPackagesQuery }), asyncHandler(controller.listPackages));
router.get('/:packageId', ...common, tenantStaff, validate({ params: validator.packageIdParam }), asyncHandler(controller.getPackage));
router.post('/', ...common, managerAndAbove, validate({ body: validator.createPackageBody }), asyncHandler(controller.createPackage));
router.patch('/:packageId', ...common, managerAndAbove, validate({ params: validator.packageIdParam, body: validator.updatePackageBody }), asyncHandler(controller.updatePackage));
router.delete('/:packageId', ...common, managerAndAbove, validate({ params: validator.packageIdParam }), asyncHandler(controller.deactivatePackage));

module.exports = router;
