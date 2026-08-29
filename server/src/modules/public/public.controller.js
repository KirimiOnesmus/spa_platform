'use strict';

const publicService = require('./public.service');
const response = require('../../utils/response');

const FAILURE = {
  PUBLIC_GETBOOKINGBYTOKEN_UNAUTHORIZED_1: (r) => response.unauthorized(r.res, 'Invalid or expired link'),
  PUBLIC_GETBOOKINGBYTOKEN_NOTFOUND_2: (r) => response.notFound(r.res, 'Booking not found'),
  PUBLIC_GETORDERBYTOKEN_UNAUTHORIZED_1: (r) => response.unauthorized(r.res, 'Invalid or expired link'),
  PUBLIC_GETORDERBYTOKEN_NOTFOUND_2: (r) => response.notFound(r.res, 'Order not found'),
  PUBLIC_SUBMITRATING_UNAUTHORIZED_1: (r) => response.unauthorized(r.res, 'Invalid, expired, or already used rating link'),
  PUBLIC_SUBMITRATING_CONFLICT_2: (r) => response.conflict(r.res, 'You have already submitted a rating for this'),
};

function sendFailure(res, result) {
  const handler = FAILURE[result.reason];
  if (!handler) throw new Error(`Unknown service failure reason: ${result.reason}`);
  return handler({ res, ...result });
}

async function getBookingByToken(req, res) {
  const result = await publicService.getBookingByToken({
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

async function getOrderByToken(req, res) {
  const result = await publicService.getOrderByToken({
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

async function submitRating(req, res) {
  const result = await publicService.submitRating({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });

  if (!result.success) return sendFailure(res, result);
  return response.created(res, result.data);
}

module.exports = {
  getBookingByToken,
  getOrderByToken,
  submitRating,
};
