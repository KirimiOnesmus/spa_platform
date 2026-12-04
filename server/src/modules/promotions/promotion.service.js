'use strict';

const promotionRepo   = require('../../repositories/promotion.repository');
const { validatePromoCode, getPromotionStats: getPromotionStatsEngine } = require('../../utils/promotionEngine');

function hasBranchAccess(branchId, userBranches) {
  return userBranches === null || userBranches.includes(branchId);
}

async function listPromotions(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { rows, total } = await promotionRepo.findByTenant(ctxTenantId, ctxQuery);
  return { success: true, data: rows, meta: { total, page: ctxQuery.page, limit: ctxQuery.limit } };
}

async function getPromotion(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const promo = await promotionRepo.findById(ctxParams.promotionId, ctxTenantId);
  if (!promo) return { success: false, reason: 'PROMOTIONS_GETPROMOTION_NOTFOUND_1' };
  return { success: true, data: promo };
}

async function getPromotionStats(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const stats = await getPromotionStatsEngine(ctxParams.promotionId, ctxTenantId);
  if (!stats) return { success: false, reason: 'PROMOTIONS_GETPROMOTIONSTATS_NOTFOUND_1' };
  return { success: true, data: stats };
}

async function createPromotion(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  if (ctxBody.appliesTo === 'services' && !ctxBody.serviceIds?.length) {
    return { success: false, reason: 'PROMOTIONS_CREATEPROMOTION_TARGETS_2' };
  }
  if (ctxBody.appliesTo === 'products' && !ctxBody.productIds?.length) {
    return { success: false, reason: 'PROMOTIONS_CREATEPROMOTION_TARGETS_2' };
  }
  if (!await promotionRepo.targetsBelongToTenant(ctxTenantId, { serviceIds: ctxBody.serviceIds, productIds: ctxBody.productIds })) {
    return { success: false, reason: 'PROMOTIONS_CREATEPROMOTION_TARGETS_2' };
  }

 if (ctxBody.promoCode) {
    const existing = await promotionRepo.findByCode(ctxTenantId, ctxBody.promoCode);
    if (existing) return { success: false, reason: 'PROMOTIONS_CREATEPROMOTION_CONFLICT_1' };
  }

  const promotionId = await promotionRepo.create({
    tenantId: ctxTenantId, createdBy: ctxUserId, ...ctxBody,
  });

  const audit = { action: 'promotion.created', targetType: 'promotion', targetId: promotionId, changes: { name: ctxBody.name, discountType: ctxBody.discountType, discountValue: ctxBody.discountValue } };

  return { success: true, data: { promotionId }, audit };
}

async function updatePromotion(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { promotionId } = ctxParams;
  const promo = await promotionRepo.findById(promotionId, ctxTenantId);
  if (!promo) return { success: false, reason: 'PROMOTIONS_UPDATEPROMOTION_NOTFOUND_1' };

  const fieldMap = {
    name: 'name', description: 'description', discountValue: 'discount_value',
    minOrderAmount: 'min_order_amount', maxDiscountCap: 'max_discount_cap',
    usageLimit: 'usage_limit', perCustomerLimit: 'per_customer_limit',
    validFrom: 'valid_from', validTo: 'valid_to', isActive: 'is_active',
  };

  const fields = {};
  for (const [key, col] of Object.entries(fieldMap)) {
    if (ctxBody[key] !== undefined) fields[col] = ctxBody[key];
  }

  await promotionRepo.update(promotionId, ctxTenantId, fields);
  const audit = { action: 'promotion.updated', targetType: 'promotion', targetId: promotionId, changes: fields };
  return { success: true, data: { promotionId, updated: true }, audit };
}

async function validatePromotion(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { promoCode, tenantCustomerId, amount, appliesTo } = ctxBody;

  const result = await validatePromoCode({
    tenantId: ctxTenantId,
    promoCode, tenantCustomerId, amount, appliesTo,
  });

  if (!result.valid) {
    const messages = {
      INVALID_CODE:           'Invalid or expired promotion code',
      USAGE_LIMIT_REACHED:    'This promotion has reached its usage limit',
      CUSTOMER_LIMIT_REACHED: 'You have already used this promotion the maximum number of times',
      BELOW_MINIMUM:          `Minimum order amount of KES ${result.minAmount} required`,
      NOT_APPLICABLE:         'This promotion does not apply to this type of order',
    };
    return { success: false, reason: 'PROMOTIONS_VALIDATEPROMOTION_BADREQUEST_1' };
  }

  return { success: true, data: {
    valid:      true,
    promotion:  result.promotion,
    discount:   result.discount,
    finalAmount: parseFloat((amount - result.discount).toFixed(2)),
  } };
}

module.exports = {
  listPromotions,
  getPromotion,
  getPromotionStats,
  createPromotion,
  updatePromotion,
  validatePromotion,
};
