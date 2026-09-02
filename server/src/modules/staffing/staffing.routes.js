'use strict';

const { Router } = require('express');
const controller = require('./staffing.controller');
const validator = require('./staffing.validator');
const { asyncHandler } = require('../../middleware/asyncHandler');
const { authenticate } = require('../../middleware/authenticate');
const { managerAndAbove } = require('../../middleware/authorize');
const { requireTenantContext } = require('../../middleware/tenantContext');
const { resolveBranchScope } = require('../../middleware/branchScope');
const { validate } = require('../../middleware/validateRequest');

const common = [authenticate, requireTenantContext, resolveBranchScope, managerAndAbove];

const staffServices = Router();
staffServices.get('/', ...common, validate({ query: validator.listStaffServicesQuery }), asyncHandler(controller.listStaffServices));
staffServices.post('/', ...common, validate({ body: validator.assignStaffServiceBody }), asyncHandler(controller.assignStaffService));
staffServices.patch('/:staffServiceId', ...common, validate({ params: validator.staffServiceIdParams, body: validator.updateStaffServiceBody }), asyncHandler(controller.updateStaffService));
staffServices.delete('/:staffServiceId', ...common, validate({ params: validator.staffServiceIdParams }), asyncHandler(controller.removeStaffService));

const staffSchedules = Router();
staffSchedules.get('/', ...common, validate({ query: validator.listSchedulesQuery }), asyncHandler(controller.listSchedules));
staffSchedules.post('/', ...common, validate({ body: validator.createScheduleBody }), asyncHandler(controller.createSchedule));
staffSchedules.delete('/:scheduleId', ...common, validate({ params: validator.scheduleIdParams }), asyncHandler(controller.removeSchedule));

const staffTimeOff = Router();
staffTimeOff.get('/', ...common, validate({ query: validator.listTimeOffQuery }), asyncHandler(controller.listTimeOff));
staffTimeOff.post('/', ...common, validate({ body: validator.createTimeOffBody }), asyncHandler(controller.createTimeOff));
staffTimeOff.delete('/:timeOffId', ...common, validate({ params: validator.timeOffIdParams }), asyncHandler(controller.cancelTimeOff));

module.exports = { staffServices, staffSchedules, staffTimeOff };
