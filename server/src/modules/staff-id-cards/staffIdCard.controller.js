'use strict';

const cardService  = require('./staffIdCard.service');
const { auditLog } = require('../../middleware/auditLogger');
const response     = require('../../utils/response');

const FAILURE = {
  // Deliberately reported as "not found" rather than "forbidden": a manager must
  // not be able to probe which staff exist at branches they cannot see.
  STAFF_NOT_FOUND:               (res) => response.notFound(res, 'Staff member not found'),
  STAFF_INACTIVE:                (res) => response.badRequest(res, 'Cannot issue a card to an inactive staff member'),
  BRANCH_FORBIDDEN:              (res) => response.forbidden(res, 'Access to this branch is not permitted'),
  BRANCH_NOT_ASSIGNED:           (res) => response.badRequest(res, 'Staff member is not assigned to that branch'),
  CARD_ALREADY_ACTIVE:           (res) => response.conflict(res, 'This staff member already has an active ID card'),
  CARD_NOT_FOUND:                (res) => response.notFound(res, 'No active ID card for this staff member'),
  CARD_NUMBER_ALLOCATION_FAILED: (res) => response.error(res, { status: 500, code: 'CARD_NUMBER_ALLOCATION_FAILED', message: 'Could not allocate a unique card number' }),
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

async function issueCard(req, res) {
  const result = await cardService.issueCard(buildContext(req));
  if (!result.success) return sendFailure(res, result);
  auditLog({ req, ...result.audit });
  return response.created(res, result.data);
}

async function regenerateQr(req, res) {
  const result = await cardService.regenerateQr(buildContext(req));
  if (!result.success) return sendFailure(res, result);
  auditLog({ req, ...result.audit });
  return response.success(res, result.data);
}

async function deactivateCard(req, res) {
  const result = await cardService.deactivateCard(buildContext(req));
  if (!result.success) return sendFailure(res, result);
  auditLog({ req, ...result.audit });
  return response.success(res, result.data);
}

async function getCardForUser(req, res) {
  const result = await cardService.getCardForUser(buildContext(req));
  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

async function listCards(req, res) {
  const result = await cardService.listCards(buildContext(req));
  if (!result.success) return sendFailure(res, result);
  return response.paginated(res, result.data, result.meta);
}

module.exports = {
  issueCard,
  regenerateQr,
  deactivateCard,
  getCardForUser,
  listCards,
};
