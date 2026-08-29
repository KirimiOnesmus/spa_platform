'use strict';

const pricingRepo   = require('../../repositories/pricing.repository');
const { previewPrice } = require('../../utils/pricingEngine');

function hasBranchAccess(branchId, userBranches) {
  return userBranches === null || userBranches.includes(branchId);
}

async function listRules(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { rows, total } = await pricingRepo.findByTenant(ctxTenantId, ctxQuery);
  return { success: true, data: rows, meta: { total, page: ctxQuery.page, limit: ctxQuery.limit } };
}

async function getRule(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const rule = await pricingRepo.findById(ctxParams.ruleId, ctxTenantId);
  if (!rule) return { success: false, reason: 'PRICING_GETRULE_NOTFOUND_1' };
  return { success: true, data: rule };
}

async function createRule(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const ruleId = await pricingRepo.create({
    tenantId:  ctxTenantId,
    createdBy: ctxUserId,
    ...ctxBody,
  });

  const audit = { action: 'pricing.changed', targetType: 'pricing_rule', targetId: ruleId, changes: { ruleName: ctxBody.ruleName, ruleType: ctxBody.ruleType } };

  return { success: true, data: { ruleId }, audit };
}

async function updateRule(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { ruleId } = ctxParams;
  const rule = await pricingRepo.findById(ruleId, ctxTenantId);
  if (!rule) return { success: false, reason: 'PRICING_UPDATERULE_NOTFOUND_1' };

  const fieldMap = {
    ruleName: 'rule_name', adjustmentType: 'adjustment_type', adjustmentValue: 'adjustment_value',
    minPrice: 'min_price', maxPrice: 'max_price', dayOfWeek: 'day_of_week',
    timeFrom: 'time_from', timeTo: 'time_to', validFrom: 'valid_from',
    validTo: 'valid_to', priority: 'priority', isActive: 'is_active',
  };

  const fields = {};
  for (const [key, col] of Object.entries(fieldMap)) {
    if (ctxBody[key] !== undefined) fields[col] = ctxBody[key];
  }

  await pricingRepo.update(ruleId, ctxTenantId, fields);
  const audit = { action: 'pricing.changed', targetType: 'pricing_rule', targetId: ruleId, changes: fields };

  return { success: true, data: { ruleId, updated: true }, audit };
}

async function removeRule(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const rule = await pricingRepo.findById(ctxParams.ruleId, ctxTenantId);
  if (!rule) return { success: false, reason: 'PRICING_REMOVERULE_NOTFOUND_1' };
  await pricingRepo.remove(ctxParams.ruleId, ctxTenantId);
  const audit = { action: 'pricing.changed', targetType: 'pricing_rule', targetId: ctxParams.ruleId, changes: { deactivated: true } };
  return { success: true, audit };
}

async function previewService(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { serviceId, branchId, date, time } = ctxQuery;
  const preview = await previewPrice({
    tenantId: ctxTenantId,
    serviceId, branchId, date, time,
  });
  return { success: true, data: preview };
}

module.exports = {
  listRules,
  getRule,
  createRule,
  updateRule,
  removeRule,
  previewService,
};
