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
  PUBLIC_CATALOGUE_NOT_FOUND: (r) => response.notFound(r.res, 'Salon not found'),
  PUBLIC_ORDER_NOT_IN_TRANSIT: (r) => response.badRequest(r.res, 'This order is not waiting for delivery confirmation'),
  PUBLIC_ORDER_CODE_MISMATCH: (r) => response.badRequest(r.res, 'That code does not match an item on this order'),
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

async function getCatalogueBySlug(req, res) {
  const result = await publicService.getCatalogueBySlug({
    ctxParams: req.params,
  });
  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

async function getRatingByToken(req, res) {
  const result = await publicService.getRatingByToken({ ctxParams: req.params });
  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

async function confirmOrderReceipt(req, res) {
  const result = await publicService.confirmOrderReceipt({ ctxParams: req.params, ctxBody: req.body });
  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

module.exports = {
  getBookingByToken,
  getOrderByToken,
  submitRating,
  getRatingByToken,
  confirmOrderReceipt,
  getCatalogueBySlug,
};
