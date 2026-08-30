'use strict';

const deviceService = require('./device.service');
const { auditLog }  = require('../../middleware/auditLogger');
const response      = require('../../utils/response');

const FAILURE = {
  BRANCH_FORBIDDEN:      (res) => response.forbidden(res, 'Access to this branch is not permitted'),
  BRANCH_NOT_FOUND:      (res) => response.notFound(res, 'Branch not found'),
  BRANCH_INACTIVE:       (res) => response.badRequest(res, 'Cannot provision a device for an inactive branch'),
  DEVICE_NOT_FOUND:      (res) => response.notFound(res, 'Device not found'),
  DEVICE_ALREADY_REVOKED:(res) => response.conflict(res, 'Device is already revoked'),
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
    ctxParams:       req.params,
    ctxQuery:        req.query,
    ctxBody:         req.body,
  };
}

async function provisionDevice(req, res) {
  const result = await deviceService.provisionDevice(buildContext(req));
  if (!result.success) return sendFailure(res, result);
  auditLog({ req, ...result.audit });
  return response.created(res, result.data);
}

async function listDevices(req, res) {
  const result = await deviceService.listDevices(buildContext(req));
  if (!result.success) return sendFailure(res, result);
  return response.paginated(res, result.data, result.meta);
}

async function getDevice(req, res) {
  const result = await deviceService.getDevice(buildContext(req));
  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

async function revokeDevice(req, res) {
  const result = await deviceService.revokeDevice(buildContext(req));
  if (!result.success) return sendFailure(res, result);
  auditLog({ req, ...result.audit });
  return response.success(res, result.data);
}

module.exports = {
  provisionDevice,
  listDevices,
  getDevice,
  revokeDevice,
};
