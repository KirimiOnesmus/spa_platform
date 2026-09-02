'use strict';

const holdService = require('./bookingHold.service');
const holdPayment = require('../payments/holdPayment.service');
const { auditLog } = require('../../middleware/auditLogger');
const response = require('../../utils/response');

const FAILURE = {
  HOLD_NOT_FOUND:          (res) => response.notFound(res, 'Booking hold not found'),
  HOLD_NOT_ACTIVE:         (res) => response.badRequest(res, 'This hold is no longer active'),
  BRANCH_FORBIDDEN:        (res) => response.forbidden(res, 'Access to this branch is not permitted'),
  BRANCH_NOT_FOUND:        (res) => response.notFound(res, 'Branch not found'),
  BRANCH_INACTIVE:         (res) => response.badRequest(res, 'Branch is not active'),
  SERVICE_NOT_AT_BRANCH:   (res) => response.badRequest(res, 'Service is not available at this branch'),
  STAFF_NOT_AT_BRANCH:     (res) => response.badRequest(res, 'Staff member is not assigned to this branch'),
  STAFF_NOT_QUALIFIED:     (res) => response.conflict(res, 'This staff member is not qualified for the service at this branch'),
  STAFF_NOT_SCHEDULED:     (res) => response.conflict(res, 'This staff member is not scheduled at that time'),
  STAFF_ON_LEAVE:          (res) => response.conflict(res, 'This staff member is on leave at that time'),
  STAFF_BUSY:              (res) => response.conflict(res, 'Staff member already has an appointment at this time'),
  HOLD_CONFLICT:           (res) => response.conflict(res, 'That slot is already held'),
  OUTSIDE_BOOKING_WINDOW:  (res) => response.badRequest(res, 'That time is outside the branch booking window'),
  CUSTOMER_BLOCKED:        (res) => response.forbidden(res, 'Customer is blocked'),
  PAYER_PHONE_REQUIRED:    (res) => response.badRequest(res, 'An M-Pesa phone number is required'),
  PAYMENT_AMOUNT_INVALID:  (res) => response.badRequest(res, 'Payment amount must be greater than zero'),
  PAYMENT_ACCOUNT_NOT_CONFIGURED: (res) => response.badRequest(res, 'No M-Pesa account is configured for this branch'),
  PROVIDER_NOT_CONFIGURED: (res) => response.badRequest(res, 'M-Pesa is not configured on this platform'),
  PROVIDER_UNSUPPORTED:    (res) => response.badRequest(res, 'That payment provider is not supported'),
  CREDENTIALS_UNREADABLE:  (res) => response.badRequest(res, 'Payment credentials could not be read'),
  INVALID_PROVIDER_CONFIGURATION: (res) => response.badRequest(res, 'M-Pesa configuration is incomplete'),
};

function sendFailure(res, result) {
  const handler = FAILURE[result.reason];
  if (!handler) throw new Error(`Unknown hold failure: ${result.reason}`);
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

async function listHolds(req, res) {
  const result = await holdService.listHolds(ctx(req));
  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

async function getHold(req, res) {
  const result = await holdService.getHold(ctx(req));
  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

async function createHold(req, res) {
  const result = await holdService.createHold(ctx(req));
  if (!result.success) return sendFailure(res, result);
  if (result.audit) auditLog({ req, ...result.audit });
  return response.created(res, result.data);
}

async function releaseHold(req, res) {
  const result = await holdService.releaseHold(ctx(req));
  if (!result.success) return sendFailure(res, result);
  if (result.audit) auditLog({ req, ...result.audit });
  return response.success(res, result.data);
}

async function startStk(req, res) {
  try {
    const result = await holdPayment.startHoldStk(ctx(req));
    if (!result.success) return sendFailure(res, result);
    if (result.audit) auditLog({ req, ...result.audit });
    return response.created(res, result.data);
  } catch (err) {
    return response.badRequest(res, err.message || 'Could not start M-Pesa payment');
  }
}

async function getPayment(req, res) {
  const result = await holdPayment.getHoldPayment(ctx(req));
  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

module.exports = { listHolds, getHold, createHold, releaseHold, startStk, getPayment, FAILURE };
