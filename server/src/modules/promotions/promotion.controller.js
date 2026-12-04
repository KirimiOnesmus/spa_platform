'use strict';

const promotionService = require('./promotion.service');
const { auditLog } = require('../../middleware/auditLogger');
const response = require('../../utils/response');

const FAILURE = {
  PROMOTIONS_GETPROMOTION_NOTFOUND_1: (r) => response.notFound(r.res, 'Promotion not found'),
  PROMOTIONS_GETPROMOTIONSTATS_NOTFOUND_1: (r) => response.notFound(r.res, 'Promotion not found'),
  PROMOTIONS_CREATEPROMOTION_CONFLICT_1: (r) => response.conflict(r.res, 'A promotion with this code already exists'),
  PROMOTIONS_CREATEPROMOTION_TARGETS_2: (r) => response.badRequest(r.res, 'Choose valid items for this promotion'),
  PROMOTIONS_UPDATEPROMOTION_NOTFOUND_1: (r) => response.notFound(r.res, 'Promotion not found'),
  PROMOTIONS_VALIDATEPROMOTION_BADREQUEST_1: (r) => response.badRequest(r.res, 'Promotion not applicable'),
};

function sendFailure(res, result) {
  const handler = FAILURE[result.reason];
  if (!handler) throw new Error(`Unknown service failure reason: ${result.reason}`);
  return handler({ res, ...result });
}

async function listPromotions(req, res) {
  const result = await promotionService.listPromotions({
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

async function getPromotion(req, res) {
  const result = await promotionService.getPromotion({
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

async function getPromotionStats(req, res) {
  const result = await promotionService.getPromotionStats({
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

async function createPromotion(req, res) {
  const result = await promotionService.createPromotion({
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

async function updatePromotion(req, res) {
  const result = await promotionService.updatePromotion({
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

async function validatePromotion(req, res) {
  const result = await promotionService.validatePromotion({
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

module.exports = {
  listPromotions,
  getPromotion,
  getPromotionStats,
  createPromotion,
  updatePromotion,
  validatePromotion,
};
