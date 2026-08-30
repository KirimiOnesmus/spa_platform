'use strict';

const { Router } = require('express');
const controller = require('./staffIdCard.controller');
const validator  = require('./staffIdCard.validator');
const { asyncHandler }          = require('../../middleware/asyncHandler');
const { authenticate }          = require('../../middleware/authenticate');
const { managerAndAbove, tenantStaff } = require('../../middleware/authorize');
const { requireTenantContext }  = require('../../middleware/tenantContext');
const { resolveBranchScope }    = require('../../middleware/branchScope');
const { validate }              = require('../../middleware/validateRequest');

const router = Router();
const common = [authenticate, requireTenantContext, resolveBranchScope];

// Must precede '/:userId/id-card' so 'id-cards' is never read as a user ID.
router.get(
  '/id-cards',
  ...common,
  managerAndAbove,
  validate({ query: validator.listCardsQuery }),
  asyncHandler(controller.listCards),
);

// Staff can read their own card; the service rejects any other subject.
router.get(
  '/:userId/id-card',
  ...common,
  tenantStaff,
  validate({ params: validator.userParams }),
  asyncHandler(controller.getCardForUser),
);

router.post(
  '/:userId/id-card/issue',
  ...common,
  managerAndAbove,
  validate({ params: validator.userParams, body: validator.issueCardBody }),
  asyncHandler(controller.issueCard),
);

router.post(
  '/:userId/id-card/regenerate-qr',
  ...common,
  managerAndAbove,
  validate({ params: validator.userParams }),
  asyncHandler(controller.regenerateQr),
);

router.post(
  '/:userId/id-card/deactivate',
  ...common,
  managerAndAbove,
  validate({ params: validator.userParams, body: validator.deactivateCardBody }),
  asyncHandler(controller.deactivateCard),
);

module.exports = router;
