'use strict';

const publicService = require('./public.service');
const conversationService = require('../conversations/conversation.service');
const response = require('../../utils/response');

const FAILURE = {
  PUBLIC_GETBOOKINGBYTOKEN_UNAUTHORIZED_1: (r) => response.unauthorized(r.res, 'Invalid or expired link'),
  PUBLIC_GETBOOKINGBYTOKEN_NOTFOUND_2: (r) => response.notFound(r.res, 'Booking not found'),
  PUBLIC_GETORDERBYTOKEN_UNAUTHORIZED_1: (r) => response.unauthorized(r.res, 'Invalid or expired link'),
  PUBLIC_GETORDERBYTOKEN_NOTFOUND_2: (r) => response.notFound(r.res, 'Order not found'),
  PUBLIC_SUBMITRATING_UNAUTHORIZED_1: (r) => response.unauthorized(r.res, 'Invalid, expired, or already used rating link'),
  PUBLIC_SUBMITRATING_CONFLICT_2: (r) => response.conflict(r.res, 'You have already submitted a rating for this'),
  PUBLIC_CATALOGUE_NOT_FOUND: (r) => response.notFound(r.res, 'Salon not found'),
  PUBLIC_CHAT_NOT_FOUND: (r) => response.notFound(r.res, 'Salon not found'),
  PUBLIC_CHAT_DISABLED: (r) => response.notFound(r.res, 'Website chat is not enabled for this salon'),
  PUBLIC_CHAT_UNAUTHORIZED: (r) => response.unauthorized(r.res, 'Chat session is missing or has expired'),
  CUSTOMER_BLOCKED: (r) => response.forbidden(r.res, 'Customer is blocked'),
  MESSAGE_REQUIRED: (r) => response.badRequest(r.res, 'Message body is required'),
  PUBLIC_ORDER_NOT_IN_TRANSIT: (r) => response.badRequest(r.res, 'This order is not waiting for delivery confirmation'),
  PUBLIC_ORDER_CODE_MISMATCH: (r) => response.badRequest(r.res, 'That code does not match an item on this order'),
  PUBLIC_CHECKOUT_UNAUTHORIZED: (r) => response.unauthorized(r.res, 'This checkout link is invalid or has expired'),
  PUBLIC_CHECKOUT_UNSUPPORTED: (r) => response.badRequest(r.res, 'This checkout link cannot be used'),
  HOLD_NOT_FOUND: (r) => response.notFound(r.res, 'That hold was not found'),
  HOLD_NOT_ACTIVE: (r) => response.badRequest(r.res, 'That hold is no longer active'),
  PAYER_PHONE_REQUIRED: (r) => response.badRequest(r.res, 'Enter the M-Pesa number to pay with'),
  PUBLIC_BOOKING_LOOKUP_REQUIRED: (r) => response.badRequest(r.res, 'Enter a phone number or booking reference'),
  APPOINTMENTS_CREATEAPPOINTMENT_FORBIDDEN_1: (r) => response.forbidden(r.res, 'Branch access denied'),
  APPOINTMENTS_CREATEAPPOINTMENT_BADREQUEST_2: (r) => response.badRequest(r.res, 'Service is not available at this branch'),
  APPOINTMENTS_CREATEAPPOINTMENT_FORBIDDEN_4: (r) => response.forbidden(r.res, 'Customer is blocked'),
  BRANCH_NOT_FOUND: (r) => response.notFound(r.res, 'Branch not found'),
  BRANCH_INACTIVE: (r) => response.badRequest(r.res, 'Branch is not active'),
  SERVICE_NOT_AT_BRANCH: (r) => response.badRequest(r.res, 'Service is not available at this branch'),
  STAFF_NOT_AT_BRANCH: (r) => response.badRequest(r.res, 'No staff is assigned to this branch'),
  STAFF_NOT_QUALIFIED: (r) => response.conflict(r.res, 'No staff is qualified for this service at that time'),
  STAFF_NOT_SCHEDULED: (r) => response.conflict(r.res, 'No staff is scheduled at that time'),
  STAFF_ON_LEAVE: (r) => response.conflict(r.res, 'Staff are on leave at that time'),
  STAFF_BUSY: (r) => response.conflict(r.res, 'That chair is already booked'),
  HOLD_CONFLICT: (r) => response.conflict(r.res, 'That slot is already held'),
  OUTSIDE_BOOKING_WINDOW: (r) => response.badRequest(r.res, 'That time is outside the branch booking window'),
};

function sendFailure(res, result) {
  const handler = FAILURE[result.reason];
  if (handler) return handler({ res, ...result });
  return response.badRequest(res, 'Could not complete that booking request');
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

async function listPublicAvailability(req, res) {
  const result = await publicService.listPublicAvailability({
    ctxParams: req.params,
    ctxQuery: req.query,
  });
  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

async function createPublicBooking(req, res) {
  const result = await publicService.createPublicBooking({
    ctxParams: req.params,
    ctxBody: req.body,
  });
  if (!result.success) return sendFailure(res, result);
  return response.created(res, result.data);
}

async function lookupPublicBooking(req, res) {
  const result = await publicService.lookupPublicBooking({
    ctxParams: req.params,
    ctxBody: req.body,
    ctxQuery: req.query,
  });
  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

function publicChatCtx(req) {
  return {
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
    ctxChatToken: req.headers['x-chat-token'] || req.body?.sessionToken || req.query.sessionToken,
  };
}

async function getPublicChat(req, res) {
  const result = await conversationService.publicChatInfo(publicChatCtx(req));
  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

async function startPublicChat(req, res) {
  const result = await conversationService.publicStartChat(publicChatCtx(req));
  if (!result.success) return sendFailure(res, result);
  return response.created(res, result.data);
}

async function listPublicChatMessages(req, res) {
  const result = await conversationService.publicListMessages(publicChatCtx(req));
  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

async function postPublicChatMessage(req, res) {
  const result = await conversationService.publicPostMessage(publicChatCtx(req));
  if (!result.success) return sendFailure(res, result);
  return response.created(res, result.data);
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

async function getCheckoutByToken(req, res) {
  const result = await publicService.getCheckoutByToken({ ctxParams: req.params });
  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

async function startCheckoutPayment(req, res) {
  const result = await publicService.startCheckoutPayment({
    ctxParams: req.params,
    ctxBody: req.body,
  });
  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

async function getCheckoutStatus(req, res) {
  const result = await publicService.getCheckoutStatus({ ctxParams: req.params });
  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

module.exports = {
  getCheckoutByToken,
  startCheckoutPayment,
  getCheckoutStatus,
  getBookingByToken,
  getOrderByToken,
  submitRating,
  getRatingByToken,
  confirmOrderReceipt,
  getCatalogueBySlug,
  listPublicAvailability,
  createPublicBooking,
  lookupPublicBooking,
  getPublicChat,
  startPublicChat,
  listPublicChatMessages,
  postPublicChatMessage,
};
