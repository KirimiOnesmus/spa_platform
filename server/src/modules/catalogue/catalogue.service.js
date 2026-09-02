'use strict';

const catalogueRepo = require('../../repositories/catalogue.repository');
const { ROLES } = require('../../config/constants');
const { hasBranchAccess, resolveScopedBranchIds } = require('../../utils/branchAccess');

async function listPackages(ctx) {
  const branchIds = resolveScopedBranchIds(ctx.ctxQuery.branchId, ctx.ctxUserBranches);
  const { rows, total } = await catalogueRepo.findByTenant(ctx.ctxTenantId, {
    ...ctx.ctxQuery,
    branchIds,
  });
  return { success: true, data: rows, meta: { total, page: ctx.ctxQuery.page, limit: ctx.ctxQuery.limit } };
}

async function getPackage(ctx) {
  const pkg = await catalogueRepo.findById(ctx.ctxParams.packageId, ctx.ctxTenantId);
  if (!pkg) return { success: false, reason: 'CATALOGUE_NOT_FOUND' };
  if (pkg.branch_id && !hasBranchAccess(pkg.branch_id, ctx.ctxUserBranches)) {
    return { success: false, reason: 'CATALOGUE_BRANCH_FORBIDDEN' };
  }
  return { success: true, data: pkg };
}

async function createPackage(ctx) {
  const { branchId } = ctx.ctxBody;
  if (ctx.ctxRole === ROLES.MANAGER) {
    if (!branchId || !hasBranchAccess(branchId, ctx.ctxUserBranches)) {
      return { success: false, reason: 'CATALOGUE_BRANCH_FORBIDDEN' };
    }
  } else if (branchId && !hasBranchAccess(branchId, ctx.ctxUserBranches)) {
    return { success: false, reason: 'CATALOGUE_BRANCH_FORBIDDEN' };
  }

  const packageId = await catalogueRepo.create({ tenantId: ctx.ctxTenantId, ...ctx.ctxBody });
  return {
    success: true,
    data: { packageId },
    audit: { action: 'catalogue.package_created', targetType: 'catalogue_package', targetId: packageId, changes: { name: ctx.ctxBody.name, packageType: ctx.ctxBody.packageType, branchId } },
  };
}

async function updatePackage(ctx) {
  const pkg = await catalogueRepo.findById(ctx.ctxParams.packageId, ctx.ctxTenantId);
  if (!pkg) return { success: false, reason: 'CATALOGUE_NOT_FOUND' };
  if (ctx.ctxRole === ROLES.MANAGER && !pkg.branch_id) {
    return { success: false, reason: 'CATALOGUE_BRANCH_FORBIDDEN' };
  }
  if (pkg.branch_id && !hasBranchAccess(pkg.branch_id, ctx.ctxUserBranches)) {
    return { success: false, reason: 'CATALOGUE_BRANCH_FORBIDDEN' };
  }

  const fieldMap = {
    name: 'name', packageType: 'package_type', description: 'description', imageUrl: 'image_url',
    price: 'price', durationMinutes: 'duration_minutes', isPublic: 'is_public', isActive: 'is_active',
    displayOrder: 'display_order', branchId: 'branch_id',
  };
  const fields = {};
  for (const [key, col] of Object.entries(fieldMap)) {
    if (ctx.ctxBody[key] !== undefined) fields[col] = ctx.ctxBody[key];
  }
  if (fields.image_url === '') fields.image_url = null;
  if (fields.branch_id && !hasBranchAccess(fields.branch_id, ctx.ctxUserBranches)) {
    return { success: false, reason: 'CATALOGUE_BRANCH_FORBIDDEN' };
  }
  await catalogueRepo.update(ctx.ctxParams.packageId, ctx.ctxTenantId, fields, ctx.ctxBody.serviceIds);
  return { success: true, data: { packageId: ctx.ctxParams.packageId, updated: true } };
}

async function deactivatePackage(ctx) {
  const pkg = await catalogueRepo.findById(ctx.ctxParams.packageId, ctx.ctxTenantId);
  if (!pkg) return { success: false, reason: 'CATALOGUE_NOT_FOUND' };
  if (pkg.branch_id && !hasBranchAccess(pkg.branch_id, ctx.ctxUserBranches)) {
    return { success: false, reason: 'CATALOGUE_BRANCH_FORBIDDEN' };
  }
  if (ctx.ctxRole === ROLES.MANAGER && !pkg.branch_id) {
    return { success: false, reason: 'CATALOGUE_BRANCH_FORBIDDEN' };
  }
  await catalogueRepo.deactivate(ctx.ctxParams.packageId, ctx.ctxTenantId);
  return { success: true, data: { packageId: ctx.ctxParams.packageId, deactivated: true } };
}

module.exports = { listPackages, getPackage, createPackage, updatePackage, deactivatePackage };
