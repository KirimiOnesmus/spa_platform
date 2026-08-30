'use strict';

const { Router } = require('express');
const controller = require('./device.controller');
const validator  = require('./device.validator');
const { asyncHandler }         = require('../../middleware/asyncHandler');
const { authenticate }         = require('../../middleware/authenticate');
const { managerAndAbove }      = require('../../middleware/authorize');
const { requireTenantContext } = require('../../middleware/tenantContext');
const { resolveBranchScope }   = require('../../middleware/branchScope');
const { validate }             = require('../../middleware/validateRequest');

const router = Router();
const common = [authenticate, requireTenantContext, resolveBranchScope, managerAndAbove];

router.get(
  '/',
  ...common,
  validate({ query: validator.listDevicesQuery }),
  asyncHandler(controller.listDevices),
);

router.post(
  '/',
  ...common,
  validate({ body: validator.provisionDeviceBody }),
  asyncHandler(controller.provisionDevice),
);

router.get(
  '/:deviceId',
  ...common,
  validate({ params: validator.deviceIdParams }),
  asyncHandler(controller.getDevice),
);

router.post(
  '/:deviceId/revoke',
  ...common,
  validate({ params: validator.deviceIdParams }),
  asyncHandler(controller.revokeDevice),
);

module.exports = router;
