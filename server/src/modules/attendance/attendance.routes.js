'use strict';

const { Router } = require('express');
const controller = require('./attendance.controller');
const validator  = require('./attendance.validator');
const { asyncHandler }         = require('../../middleware/asyncHandler');
const { authenticate }         = require('../../middleware/authenticate');
const { managerAndAbove, tenantStaff } = require('../../middleware/authorize');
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

router.post(
  '/device/heartbeat',
  deviceAuthenticate,
  asyncHandler(controller.deviceHeartbeat),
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

router.get('/me', ...staffCommon, tenantStaff, asyncHandler(controller.currentShift));
router.post('/me/clock-in', ...staffCommon, tenantStaff, validate({ body: validator.clockInBody }), asyncHandler(controller.appClockIn));
router.post('/me/clock-out', ...staffCommon, tenantStaff, asyncHandler(controller.appClockOut));
router.post('/me/break', ...staffCommon, tenantStaff, validate({ body: validator.breakBody }), asyncHandler(controller.toggleBreak));
router.get('/floor', ...staffCommon, managerAndAbove, asyncHandler(controller.floorStatus));

module.exports = router;
