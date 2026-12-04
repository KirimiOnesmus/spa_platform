"use strict";

const serviceRepo = require("../../repositories/service.repository");
const branchRepo = require("../../repositories/branch.repository");
const { hasBranchAccess, assertBranchIdsInScope } = require("../../utils/branchAccess");

async function listCategories(ctx) {
  const { ctxTenantId } = ctx;
  const categories = await serviceRepo.findCategories(ctxTenantId);
  return { success: true, data: categories };
}

async function createCategory(ctx) {
  const { ctxTenantId, ctxBody } = ctx;
  const categoryId = await serviceRepo.createCategory({
    tenantId: ctxTenantId,
    ...ctxBody,
  });
  return { success: true, data: { categoryId } };
}

async function listServices(ctx) {
  const { ctxTenantId, ctxQuery } = ctx;
  const { categoryId, activeOnly, search, page, limit } = ctxQuery;
  const { rows, total } = await serviceRepo.findByTenant(ctxTenantId, {
    categoryId,
    activeOnly,
    search,
    page,
    limit,
  });
  return { success: true, data: rows, meta: { total, page, limit } };
}

async function listServicesByBranch(ctx) {
  const { ctxTenantId, ctxUserBranches, ctxParams } = ctx;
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
  const { ctxTenantId, ctxParams } = ctx;
  const service = await serviceRepo.findById(ctxParams.serviceId);
  if (!service || service.tenant_id !== ctxTenantId)
    return { success: false, reason: "SERVICES_GETSERVICE_NOTFOUND_1" };
  const branches = await serviceRepo.findAssignedBranches(ctxParams.serviceId, ctxTenantId);
  return {
    success: true,
    data: {
      ...service,
      branches,
      branch_ids: branches.map((row) => row.branch_id),
    },
  };
}

async function createService(ctx) {
  const { ctxTenantId, ctxUserBranches, ctxBody } = ctx;
  const branchIds = ctxBody.branchIds || [];

  if (!assertBranchIdsInScope(branchIds, ctxUserBranches)) {
    return { success: false, reason: "SERVICES_CREATESERVICE_FORBIDDEN_1" };
  }
  if (ctxUserBranches !== null && !branchIds.length) {
    return { success: false, reason: "SERVICES_CREATESERVICE_BADREQUEST_2" };
  }

  const serviceId = await serviceRepo.create({
    tenantId: ctxTenantId,
    ...ctxBody,
  });

  for (const branchId of branchIds) {
    await serviceRepo.assignToBranch({
      branchId,
      serviceId,
      tenantId: ctxTenantId,
    });
  }

  const audit = {
    action: "pricing.changed",
    targetType: "service",
    targetId: serviceId,
    changes: { name: ctxBody.name, basePrice: ctxBody.basePrice, branchIds },
  };
  return { success: true, data: { serviceId }, audit };
}

async function updateService(ctx) {
  const { ctxTenantId, ctxUserBranches, ctxParams, ctxBody } = ctx;
  const { serviceId } = ctxParams;
  const service = await serviceRepo.findById(serviceId);
  if (!service || service.tenant_id !== ctxTenantId)
    return { success: false, reason: "SERVICES_UPDATESERVICE_NOTFOUND_1" };

  const fieldMap = {
    name: "name",
    description: "description",
    imageUrl: "image_url",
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
  if (fields.image_url === '') fields.image_url = null;
  if (fields.description === '') fields.description = null;

  if (Object.keys(fields).length) {
    await serviceRepo.update(serviceId, ctxTenantId, fields);
  }

  let syncedBranches = null;
  if (ctxBody.branchIds !== undefined) {
    const nextIds = [...new Set((ctxBody.branchIds || []).filter(Boolean))];
    if (!assertBranchIdsInScope(nextIds, ctxUserBranches)) {
      return { success: false, reason: "SERVICES_UPDATESERVICE_FORBIDDEN_2" };
    }
    if (ctxUserBranches !== null && !nextIds.length) {
      return { success: false, reason: "SERVICES_UPDATESERVICE_BADREQUEST_3" };
    }

    const current = await serviceRepo.findAssignedBranches(serviceId, ctxTenantId);
    const currentIds = current.map((row) => row.branch_id);
    const hiddenIds = currentIds.filter((id) => !hasBranchAccess(id, ctxUserBranches));
    const visibleCurrent = currentIds.filter((id) => hasBranchAccess(id, ctxUserBranches));
    const toAdd = nextIds.filter((id) => !visibleCurrent.includes(id));
    const toRemove = visibleCurrent.filter((id) => !nextIds.includes(id));

    for (const branchId of toAdd) {
      await serviceRepo.assignToBranch({ branchId, serviceId, tenantId: ctxTenantId });
    }
    for (const branchId of toRemove) {
      await serviceRepo.removeFromBranch({ branchId, serviceId });
    }
    syncedBranches = [...hiddenIds, ...nextIds];
    fields.branchIds = syncedBranches;
  }

  const audit = {
    action: "pricing.changed",
    targetType: "service",
    targetId: serviceId,
    changes: fields,
  };
  return { success: true, data: { serviceId, updated: true, branchIds: syncedBranches }, audit };
}

async function assignServiceToBranch(ctx) {
  const { ctxTenantId, ctxUserBranches, ctxParams, ctxBody } = ctx;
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
    tenantId: ctxTenantId,
    ...ctxBody,
  });
  return { success: true, data: { serviceId, branchId, assigned: true } };
}

async function removeServiceFromBranch(ctx) {
  const { ctxUserBranches, ctxParams } = ctx;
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
