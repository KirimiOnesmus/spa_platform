'use strict';

const attendanceService = require('./attendance.service');
const { auditLog }      = require('../../middleware/auditLogger');
const response          = require('../../utils/response');
const db                = require('../../config/database');

const FAILURE = {
  SCAN_REJECTED:       (res) => response.forbidden(res, attendanceService.GENERIC_SCAN_REJECTED),
  BRANCH_FORBIDDEN:    (res) => response.forbidden(res, 'Access to this branch is not permitted'),
  SHIFT_NOT_FOUND:     (res) => response.notFound(res, 'Shift not found'),
  INVALID_SHIFT_BOUNDS:(res) => response.badRequest(res, 'Clock-out must be after clock-in'),
  ALREADY_CLOCKED_IN:  (res) => response.conflict(res, 'You are already clocked in'),
  BREAK_ALREADY_OPEN:  (res) => response.badRequest(res, 'A break is already in progress'),
  BREAK_NOT_OPEN:      (res) => response.badRequest(res, 'No break is in progress'),
};

function sendFailure(res, result) {
  const handler = FAILURE[result.reason];
  if (handler) return handler(res, result);
  return response.badRequest(res, 'Request could not be completed');
}

function buildContext(req) {
  return {
    ctxTenantId:     req.tenant?.tenantId,
    ctxUserId:       req.user?.userId,
    ctxRole:         req.user?.role,
    ctxUserBranches: req.userBranches,
    ctxDevice:       req.device,
    ctxParams:       req.params,
    ctxQuery:        req.query,
    ctxBody:         req.body,
  };
}

function writeAudit(req, audit) {
  if (!audit) return;
  auditLog({
    req,
    ...audit,
    tenantId: audit.tenantId ?? req.tenant?.tenantId ?? req.device?.tenantId,
    branchId: audit.branchId ?? req.device?.branchId,
  });
}

async function scan(req, res) {
  const result = await attendanceService.scan(buildContext(req));
  writeAudit(req, result.audit);
  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

async function listShifts(req, res) {
  const result = await attendanceService.listShifts(buildContext(req));
  if (!result.success) return sendFailure(res, result);
  return response.paginated(res, result.data, result.meta);
}

async function getShift(req, res) {
  const result = await attendanceService.getShift(buildContext(req));
  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

async function editShift(req, res) {
  const result = await attendanceService.editShift(buildContext(req));
  if (!result.success) return sendFailure(res, result);
  writeAudit(req, result.audit);
  return response.success(res, result.data);
}

async function currentShift(req, res) {
  const result = await attendanceService.currentShift(buildContext(req));
  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

async function appClockIn(req, res) {
  const result = await attendanceService.appClockIn(buildContext(req));
  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

async function appClockOut(req, res) {
  const result = await attendanceService.appClockOut(buildContext(req));
  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

async function toggleBreak(req, res) {
  const result = await attendanceService.toggleBreak(buildContext(req));
  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

async function floorStatus(req, res) {
  const result = await attendanceService.floorStatus(buildContext(req));
  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

async function deviceHeartbeat(req, res) {
  const branch = await db.queryOne(
    'SELECT name FROM branches WHERE branch_id = ?',
    [req.device.branchId],
  );

  return response.success(res, {
    paired: true,
    deviceId: req.device.deviceId,
    name: req.device.name,
    branchId: req.device.branchId,
    branchName: branch?.name || null,
  });
}

module.exports = {
  scan,
  listShifts,
  getShift,
  editShift,
  currentShift,
  appClockIn,
  appClockOut,
  toggleBreak,
  floorStatus,
  deviceHeartbeat,
};
