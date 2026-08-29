"use strict";

const serviceRepo = require("../../repositories/service.repository");
const branchRepo = require("../../repositories/branch.repository");

function hasBranchAccess(branchId, userBranches) {
  return userBranches === null || userBranches.includes(branchId);
}

async function listCategories(ctx) {
  const {
    ctxTenantId,
    ctxUserId,
    ctxUserBranches,
    ctxRole,
    ctxParams,
    ctxQuery,
    ctxBody,
  } = ctx;

  const categories = await serviceRepo.findCategories(ctxTenantId);
  return { success: true, data: categories };
}

async function createCategory(ctx) {
  const {
    ctxTenantId,
    ctxUserId,
    ctxUserBranches,
    ctxRole,
    ctxParams,
    ctxQuery,
    ctxBody,
  } = ctx;

  const categoryId = await serviceRepo.createCategory({
    tenantId: ctxTenantId,
    ...ctxBody,
  });
  return { success: true, data: { categoryId } };
}

async function listServices(ctx) {
  const {
    ctxTenantId,
    ctxUserId,
    ctxUserBranches,
    ctxRole,
    ctxParams,
    ctxQuery,
    ctxBody,
  } = ctx;

  const { categoryId, activeOnly, page, limit } = ctxQuery;
  const { rows, total } = await serviceRepo.findByTenant(ctxTenantId, {
    categoryId,
    activeOnly,
    page,
    limit,
  });
  return { success: true, data: rows, meta: { total, page, limit } };
}

async function listServicesByBranch(ctx) {
  const {
    ctxTenantId,
    ctxUserId,
    ctxUserBranches,
    ctxRole,
    ctxParams,
    ctxQuery,
    ctxBody,
  } = ctx;

  const { branchId } = ctxParams;
  if (!hasBranchAccess(branchId, ctxUserBranches))
    return {
      success: false,
      reason: "SERVICES_LISTSERVICESBYBRANCH_FORBIDDEN_1",
    };
  const services = await serviceRepo.findByBranch(branchId, ctxTenantId);
  return { success: true, data: services };
}

async function getService(ctx) {
  const {
    ctxTenantId,
    ctxUserId,
    ctxUserBranches,
    ctxRole,
    ctxParams,
    ctxQuery,
    ctxBody,
  } = ctx;

  const service = await serviceRepo.findById(ctxParams.serviceId);
  if (!service || service.tenant_id !== ctxTenantId)
    return { success: false, reason: "SERVICES_GETSERVICE_NOTFOUND_1" };
  return { success: true, data: service };
}

async function createService(ctx) {
  const {
    ctxTenantId,
    ctxUserId,
    ctxUserBranches,
    ctxRole,
    ctxParams,
    ctxQuery,
    ctxBody,
  } = ctx;

  const serviceId = await serviceRepo.create({
    tenantId: ctxTenantId,
    ...ctxBody,
  });
  const audit = {
    action: "pricing.changed",
    targetType: "service",
    targetId: serviceId,
    changes: { name: ctxBody.name, basePrice: ctxBody.basePrice },
  };
  return { success: true, data: { serviceId }, audit };
}

async function updateService(ctx) {
  const {
    ctxTenantId,
    ctxUserId,
    ctxUserBranches,
    ctxRole,
    ctxParams,
    ctxQuery,
    ctxBody,
  } = ctx;

  const { serviceId } = ctxParams;
  const service = await serviceRepo.findById(serviceId);
  if (!service || service.tenant_id !== ctxTenantId)
    return { success: false, reason: "SERVICES_UPDATESERVICE_NOTFOUND_1" };

  const fieldMap = {
    name: "name",
    description: "description",
    durationMinutes: "duration_minutes",
    basePrice: "base_price",
    depositRequired: "deposit_required",
    depositAmount: "deposit_amount",
    displayOrder: "display_order",
    isActive: "is_active",
    categoryId: "category_id",
  };

  const fields = {};
  for (const [key, col] of Object.entries(fieldMap)) {
    if (ctxBody[key] !== undefined) fields[col] = ctxBody[key];
  }

  await serviceRepo.update(serviceId, ctxTenantId, fields);
  const audit = {
    action: "pricing.changed",
    targetType: "service",
    targetId: serviceId,
    changes: fields,
  };
  return { success: true, data: { serviceId, updated: true }, audit };
}

async function assignServiceToBranch(ctx) {
  const {
    ctxTenantId,
    ctxUserId,
    ctxUserBranches,
    ctxRole,
    ctxParams,
    ctxQuery,
    ctxBody,
  } = ctx;

  const { serviceId, branchId } = ctxParams;

  const [service, branch] = await Promise.all([
    serviceRepo.findById(serviceId),
    branchRepo.findById(branchId),
  ]);
  if (!service || service.tenant_id !== ctxTenantId)
    return {
      success: false,
      reason: "SERVICES_ASSIGNSERVICETOBRANCH_NOTFOUND_1",
    };
  if (!branch || branch.tenant_id !== ctxTenantId)
    return {
      success: false,
      reason: "SERVICES_ASSIGNSERVICETOBRANCH_NOTFOUND_2",
    };
  if (!hasBranchAccess(branchId, ctxUserBranches))
    return {
      success: false,
      reason: "SERVICES_ASSIGNSERVICETOBRANCH_FORBIDDEN_3",
    };

  await serviceRepo.assignToBranch({
    branchId,
    serviceId,
    ctxTenantId,
    ...ctxBody,
  });
  return { success: true, data: { serviceId, branchId, assigned: true } };
}

async function removeServiceFromBranch(ctx) {
  const {
    ctxTenantId,
    ctxUserId,
    ctxUserBranches,
    ctxRole,
    ctxParams,
    ctxQuery,
    ctxBody,
  } = ctx;

  const { serviceId, branchId } = ctxParams;
  if (!hasBranchAccess(branchId, ctxUserBranches))
    return {
      success: false,
      reason: "SERVICES_REMOVESERVICEFROMBRANCH_FORBIDDEN_1",
    };
  await serviceRepo.removeFromBranch({ branchId, serviceId });
  return { success: true };
}

module.exports = {
  listCategories,
  createCategory,
  listServices,
  listServicesByBranch,
  getService,
  createService,
  updateService,
  assignServiceToBranch,
  removeServiceFromBranch,
};
