'use strict';

const { Router } = require('express');
const controller = require('./user.controller');
const { asyncHandler } = require('../../middleware/asyncHandler');
const validator   = require('./user.validator');
const { authenticate }        = require('../../middleware/authenticate');
const { managerAndAbove, ownerAndAbove, tenantStaff } = require('../../middleware/authorize');
const { requireTenantContext } = require('../../middleware/tenantContext');
const { resolveBranchScope }   = require('../../middleware/branchScope');
const { validate } = require('../../middleware/validateRequest');

const router = Router();

const commonMiddleware = [authenticate, requireTenantContext, resolveBranchScope];

router.get(
  '/',
  ...commonMiddleware,
  managerAndAbove,
  validate({ query: validator.listUsersQuery }),
  asyncHandler(controller.listUsers),
);

router.get(
  '/:userId',
  ...commonMiddleware,
  tenantStaff,
  validate({ params: validator.userIdParam }),
  asyncHandler(controller.getUser),
);

router.post(
  '/',
  ...commonMiddleware,
  managerAndAbove,
  validate({ body: validator.createUser }),
  asyncHandler(controller.createUser),
);

router.patch(
  '/:userId',
  ...commonMiddleware,
  tenantStaff,
  validate({ params: validator.updateUserParams, body: validator.updateUserBody }),
  asyncHandler(controller.updateUser),
);

router.post(
  '/:userId/branches',
  ...commonMiddleware,
  managerAndAbove,
  validate({ params: validator.assignBranchParams, body: validator.assignBranchBody }),
  asyncHandler(controller.assignBranch),
);

router.delete(
  '/:userId/branches/:branchId',
  ...commonMiddleware,
  managerAndAbove,
  validate({ params: validator.removeBranchParams }),
  asyncHandler(controller.removeBranchAssignment),
);

router.delete(
  '/:userId',
  ...commonMiddleware,
  ownerAndAbove,
  validate({ params: validator.deactivateUserParams }),
  asyncHandler(controller.deactivateUser),
);

module.exports = router;
