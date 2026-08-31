'use strict';

const { Router } = require('express');
const controller = require('./appointment.controller');
const { asyncHandler } = require('../../middleware/asyncHandler');
const validator = require('./appointment.validator');
const { authenticate }    = require('../../middleware/authenticate');
const { managerAndAbove, tenantStaff } = require('../../middleware/authorize');
const { requireTenantContext }  = require('../../middleware/tenantContext');
const { resolveBranchScope } = require('../../middleware/branchScope');
const { validate } = require('../../middleware/validateRequest');

const router = Router();
const common = [authenticate, requireTenantContext, resolveBranchScope];

router.get('/', ...common, tenantStaff, validate({ query: validator.listAppointmentsQuery }), asyncHandler(controller.listAppointments));

router.get('/staff-availability', ...common, tenantStaff, validate({ query: validator.staffAvailabilityQuery }), asyncHandler(controller.listStaffAvailability));

router.get('/:appointmentId', ...common, tenantStaff, validate({ params: validator.getAppointmentParams }), asyncHandler(controller.getAppointment));

router.post('/', ...common, tenantStaff, validate({ body: validator.createAppointmentBody }), asyncHandler(controller.createAppointment));

router.patch('/:appointmentId', ...common, managerAndAbove, validate({ params: validator.updateAppointmentParams, body: validator.updateAppointmentBody }), asyncHandler(controller.updateAppointment));

router.patch('/:appointmentId/status', ...common, tenantStaff, validate({ params: validator.updateAppointmentStatusParams, body: validator.updateAppointmentStatusBody }), asyncHandler(controller.updateAppointmentStatus));

module.exports = router;
