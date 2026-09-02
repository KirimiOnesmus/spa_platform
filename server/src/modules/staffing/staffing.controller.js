'use strict';

const staffingService = require('./staffing.service');
const { auditLog } = require('../../middleware/auditLogger');
const response = require('../../utils/response');

const FAILURE = {
  STAFF_NOT_FOUND:        (res) => response.notFound(res, 'Staff member not found'),
  STAFF_ROLE_INVALID:     (res) => response.badRequest(res, 'Only staff and managers can be assigned services and hours'),
  BRANCH_FORBIDDEN:       (res) => response.forbidden(res, 'Access to this branch is not permitted'),
  BRANCH_NOT_FOUND:       (res) => response.notFound(res, 'Branch not found'),
  STAFF_NOT_AT_BRANCH:    (res) => response.badRequest(res, 'Staff member is not assigned to this branch'),
  SERVICE_NOT_AT_BRANCH:  (res) => response.badRequest(res, 'Service is not available at this branch'),
  ASSIGNMENT_NOT_FOUND:   (res) => response.notFound(res, 'Staff-service assignment not found'),
  SCHEDULE_INVALID_SPAN:  (res) => response.badRequest(res, 'Shift end must be after start'),
  SCHEDULE_DUPLICATE:     (res) => response.conflict(res, 'That shift already exists'),
  SCHEDULE_NOT_FOUND:     (res) => response.notFound(res, 'Schedule not found'),
  TIME_OFF_INVALID_SPAN:  (res) => response.badRequest(res, 'Time off must end after it starts'),
  TIME_OFF_NOT_FOUND:     (res) => response.notFound(res, 'Time off not found'),
};

function sendFailure(res, result) {
  const handler = FAILURE[result.reason];
  if (!handler) throw new Error(`Unknown staffing failure: ${result.reason}`);
  return handler(res, result);
}

function ctx(req) {
  return {
    ctxTenantId:     req.tenant?.tenantId,
    ctxUserId:       req.user?.userId,
    ctxRole:         req.user?.role,
    ctxUserBranches: req.userBranches,
    ctxParams:       req.params,
    ctxQuery:        req.query,
    ctxBody:         req.body,
  };
}

async function handle(req, res, fn, { created = false } = {}) {
  const result = await fn(ctx(req));
  if (!result.success) return sendFailure(res, result);
  if (result.audit) auditLog({ req, ...result.audit });
  return created ? response.created(res, result.data) : response.success(res, result.data);
}

module.exports = {
  listStaffServices: (req, res) => handle(req, res, staffingService.listStaffServices),
  assignStaffService: (req, res) => handle(req, res, staffingService.assignStaffService, { created: true }),
  updateStaffService: (req, res) => handle(req, res, staffingService.updateStaffService),
  removeStaffService: (req, res) => handle(req, res, staffingService.removeStaffService),
  listSchedules: (req, res) => handle(req, res, staffingService.listSchedules),
  createSchedule: (req, res) => handle(req, res, staffingService.createSchedule, { created: true }),
  removeSchedule: (req, res) => handle(req, res, staffingService.removeSchedule),
  listTimeOff: (req, res) => handle(req, res, staffingService.listTimeOff),
  createTimeOff: (req, res) => handle(req, res, staffingService.createTimeOff, { created: true }),
  cancelTimeOff: (req, res) => handle(req, res, staffingService.cancelTimeOff),
};
