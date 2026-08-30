'use strict';

const { Router } = require('express');
const controller = require('./attendance.controller');
const validator  = require('./attendance.validator');
const { asyncHandler }         = require('../../middleware/asyncHandler');
const { authenticate }         = require('../../middleware/authenticate');
const { managerAndAbove }      = require('../../middleware/authorize');
const { requireTenantContext } = require('../../middleware/tenantContext');
const { resolveBranchScope }   = require('../../middleware/branchScope');
const { deviceAuthenticate }   = require('../../middleware/deviceAuthenticate');
const { scanLimiter }          = require('../../middleware/rateLimiter');
const { validate }             = require('../../middleware/validateRequest');

const router = Router();
const staffCommon = [authenticate, requireTenantContext, resolveBranchScope];

router.post(
  '/scan',
  deviceAuthenticate,
  scanLimiter,
  validate({ body: validator.scanBody }),
  asyncHandler(controller.scan),
);

router.get(
  '/shifts',
  ...staffCommon,
  managerAndAbove,
  validate({ query: validator.listShiftsQuery }),
  asyncHandler(controller.listShifts),
);

router.get(
  '/shifts/:shiftId',
  ...staffCommon,
  managerAndAbove,
  validate({ params: validator.shiftIdParams }),
  asyncHandler(controller.getShift),
);

router.patch(
  '/shifts/:shiftId',
  ...staffCommon,
  managerAndAbove,
  validate({ params: validator.shiftIdParams, body: validator.editShiftBody }),
  asyncHandler(controller.editShift),
);

module.exports = router;
