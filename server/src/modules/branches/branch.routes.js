'use strict';

const { Router } = require('express');
const controller = require('./branch.controller');
const { asyncHandler } = require('../../middleware/asyncHandler');
const validator   = require('./branch.validator');
const { authenticate }    = require('../../middleware/authenticate');
const { managerAndAbove, tenantStaff } = require('../../middleware/authorize');
const { requireTenantContext } = require('../../middleware/tenantContext');
const { resolveBranchScope, requireBranchAccess } = require('../../middleware/branchScope');
const { validate } = require('../../middleware/validateRequest');

const router = Router();

const commonMiddleware = [authenticate, requireTenantContext, resolveBranchScope];

router.get(
  '/',
  ...commonMiddleware,
  tenantStaff,
  validate({ query: validator.listBranchesQuery }),
  asyncHandler(controller.listBranches),
);

router.get(
  '/:branchId',
  ...commonMiddleware,
  tenantStaff,
  requireBranchAccess,
  asyncHandler(controller.getBranch),
);

router.post(
  '/',
  ...commonMiddleware,
  managerAndAbove,
  validate({ body: validator.createBranch }),
  asyncHandler(controller.createBranch),
);

router.patch(
  '/:branchId',
  ...commonMiddleware,
  managerAndAbove,
  requireBranchAccess,
  validate({ body: validator.updateBranch }),
  asyncHandler(controller.updateBranch),
);

router.delete(
  '/:branchId',
  ...commonMiddleware,
  managerAndAbove,
  requireBranchAccess,
  asyncHandler(controller.deactivateBranch),
);

module.exports = router;
