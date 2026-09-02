'use strict';

const appointmentService = require('./appointment.service');
const { auditLog } = require('../../middleware/auditLogger');
const response = require('../../utils/response');

const FAILURE = {
  APPOINTMENTS_GETAPPOINTMENT_NOTFOUND_1: (r) => response.notFound(r.res, 'Appointment not found'),
  APPOINTMENTS_GETAPPOINTMENT_FORBIDDEN_2: (r) => response.forbidden(r.res, 'Access denied'),
  APPOINTMENTS_GETAPPOINTMENT_FORBIDDEN_3: (r) => response.forbidden(r.res, 'Branch access denied'),
  APPOINTMENTS_CREATEAPPOINTMENT_FORBIDDEN_1: (r) => response.forbidden(r.res, 'Branch access denied'),
  APPOINTMENTS_CREATEAPPOINTMENT_BADREQUEST_2: (r) => response.badRequest(r.res, 'Service is not available at this branch'),
  APPOINTMENTS_CREATEAPPOINTMENT_CONFLICT_3: (r) => response.conflict(r.res, 'Staff member is not available at this time'),
  APPOINTMENTS_CREATEAPPOINTMENT_FORBIDDEN_4: (r) => response.forbidden(r.res, 'Customer is blocked'),
  HOLD_NOT_FOUND: (r) => response.notFound(r.res, 'Booking hold not found'),
  HOLD_EXPIRED: (r) => response.badRequest(r.res, 'This hold has expired'),
  BRANCH_NOT_FOUND: (r) => response.notFound(r.res, 'Branch not found'),
  BRANCH_INACTIVE: (r) => response.badRequest(r.res, 'Branch is not active'),
  SERVICE_NOT_AT_BRANCH: (r) => response.badRequest(r.res, 'Service is not available at this branch'),
  STAFF_NOT_AT_BRANCH: (r) => response.badRequest(r.res, 'Staff member is not assigned to this branch'),
  STAFF_NOT_QUALIFIED: (r) => response.conflict(r.res, 'This staff member is not qualified for the service at this branch'),
  STAFF_NOT_SCHEDULED: (r) => response.conflict(r.res, 'This staff member is not scheduled at that time'),
  STAFF_ON_LEAVE: (r) => response.conflict(r.res, 'This staff member is on leave at that time'),
  STAFF_BUSY: (r) => response.conflict(r.res, 'Staff member already has an appointment at this time'),
  HOLD_CONFLICT: (r) => response.conflict(r.res, 'That slot is already held'),
  OUTSIDE_BOOKING_WINDOW: (r) => response.badRequest(r.res, 'That time is outside the branch booking window'),
  APPOINTMENTS_UPDATEAPPOINTMENT_NOTFOUND_1: (r) => response.notFound(r.res, 'Appointment not found'),
  APPOINTMENTS_UPDATEAPPOINTMENT_BADREQUEST_2: (r) => response.badRequest(r.res, `Cannot update a ${r.params.appt.status} appointment`),
  APPOINTMENTS_UPDATEAPPOINTMENT_FORBIDDEN_3: (r) => response.forbidden(r.res, 'Branch access denied'),
  APPOINTMENTS_UPDATEAPPOINTMENTSTATUS_NOTFOUND_1: (r) => response.notFound(r.res, 'Appointment not found'),
  APPOINTMENTS_UPDATEAPPOINTMENTSTATUS_FORBIDDEN_2: (r) => response.forbidden(r.res, 'Branch access denied'),
  APPOINTMENTS_UPDATEAPPOINTMENTSTATUS_FORBIDDEN_3: (r) => response.forbidden(r.res, 'Access denied'),
  APPOINTMENTS_UPDATEAPPOINTMENTSTATUS_FORBIDDEN_4: (r) => response.forbidden(r.res, 'Staff can only update to in_progress or completed'),
  APPOINTMENTS_UPDATEAPPOINTMENTSTATUS_BADREQUEST_5: (r) => response.badRequest(r.res, `Cannot transition from ${r.params.appt.status} to ${r.params.status}`),
  APPOINTMENTS_STAFFAVAILABILITY_FORBIDDEN_1: (r) => response.forbidden(r.res, 'Branch access denied'),
};

function sendFailure(res, result) {
  const handler = FAILURE[result.reason];
  if (!handler) throw new Error(`Unknown service failure reason: ${result.reason}`);
  return handler({ res, ...result });
}

async function listAppointments(req, res) {
  const result = await appointmentService.listAppointments({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });

  if (!result.success) return sendFailure(res, result);
  if (result.audit) auditLog({ req, ...result.audit });
  return response.paginated(res, result.data, result.meta);
}

async function getAppointment(req, res) {
  const result = await appointmentService.getAppointment({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });

  if (!result.success) return sendFailure(res, result);
  if (result.audit) auditLog({ req, ...result.audit });
  return response.success(res, result.data);
}

async function createAppointment(req, res) {
  const result = await appointmentService.createAppointment({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });

  if (!result.success) return sendFailure(res, result);
  if (result.audit) auditLog({ req, ...result.audit });
  return response.created(res, result.data);
}

async function updateAppointment(req, res) {
  const result = await appointmentService.updateAppointment({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });

  if (!result.success) return sendFailure(res, result);
  if (result.audit) auditLog({ req, ...result.audit });
  return response.success(res, result.data);
}

async function updateAppointmentStatus(req, res) {
  const result = await appointmentService.updateAppointmentStatus({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });

  if (!result.success) return sendFailure(res, result);
  if (result.audit) auditLog({ req, ...result.audit });
  return response.success(res, result.data);
}

async function listStaffAvailability(req, res) {
  const result = await appointmentService.listStaffAvailability({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });

  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

module.exports = {
  listAppointments,
  getAppointment,
  createAppointment,
  updateAppointment,
  updateAppointmentStatus,
  listStaffAvailability,
};
