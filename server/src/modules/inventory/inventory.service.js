'use strict';

const { AUDIT_ACTION, ROLES } = require('../../config/constants');
const inventoryRepo = require('../../repositories/inventory.repository');
const branchRepo = require('../../repositories/branch.repository');
const { hasBranchAccess, resolveScopedBranchIds } = require('../../utils/branchAccess');

async function listProducts(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { rows, total } = await inventoryRepo.findProductsByTenant(ctxTenantId, ctxQuery);
  return { success: true, data: rows, meta: { total, page: ctxQuery.page, limit: ctxQuery.limit } };
}

async function listLowStock(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const products = await inventoryRepo.getLowStockProducts(ctxTenantId);
  return { success: true, data: products };
}

async function getProduct(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const product = await inventoryRepo.findProductById(ctxParams.productId);
  if (!product || product.tenant_id !== ctxTenantId) return { success: false, reason: 'INVENTORY_GETPRODUCT_NOTFOUND_1' };
  return { success: true, data: product };
}

async function createProduct(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const productId = await inventoryRepo.createProduct({ tenantId: ctxTenantId, ...ctxBody });
  return { success: true, data: { productId } };
}

async function updateProduct(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { productId } = ctxParams;
  const product = await inventoryRepo.findProductById(productId);
  if (!product || product.tenant_id !== ctxTenantId) return { success: false, reason: 'INVENTORY_UPDATEPRODUCT_NOTFOUND_1' };

  const fieldMap = { name: 'name', sku: 'sku', description: 'description',
                     unitPrice: 'unit_price', categoryId: 'category_id', isActive: 'is_active' };
  const fields = {};
  for (const [key, col] of Object.entries(fieldMap)) {
    if (ctxBody[key] !== undefined) fields[col] = ctxBody[key];
  }

  await inventoryRepo.updateProduct(productId, ctxTenantId, fields);
  return { success: true, data: { productId, updated: true } };
}

async function adjustProduct(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { productId } = ctxParams;
  const { movementType, quantity, branchId, notes } = ctxBody;

  const product = await inventoryRepo.findProductById(productId);
  if (!product || product.tenant_id !== ctxTenantId) return { success: false, reason: 'INVENTORY_ADJUSTPRODUCT_NOTFOUND_1' };

  if (branchId && !hasBranchAccess(branchId, ctxUserBranches)) return { success: false, reason: 'INVENTORY_ADJUSTPRODUCT_FORBIDDEN_2' };

  const result = await inventoryRepo.adjustStock({
    tenantId: ctxTenantId, productId, branchId: branchId ?? null,
    movementType, quantity, notes, createdBy: ctxUserId,
  });

  const audit = { action: 'inventory.stock_adjusted', targetType: 'product', targetId: productId, changes: { movementType, quantity, quantityBefore: result.quantityBefore, quantityAfter: result.quantityAfter } };

  return { success: true, data: result, audit };
}

async function listMovements(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { rows, total } = await inventoryRepo.getMovements(ctxTenantId, ctxQuery);
  return { success: true, data: rows, meta: { total, page: ctxQuery.page, limit: ctxQuery.limit } };
}

async function listTransfers(ctx) {
  const { ctxTenantId, ctxUserBranches, ctxRole, ctxQuery } = ctx;
  const branchIds = ctxRole === ROLES.DISPATCH_OFFICER
    ? null
    : resolveScopedBranchIds(undefined, ctxUserBranches);
  const { rows, total } = await inventoryRepo.findTransfersByTenant(ctxTenantId, { ...ctxQuery, branchIds });
  return { success: true, data: rows, meta: { total, page: ctxQuery.page, limit: ctxQuery.limit } };
}

async function getTransfer(ctx) {
  const { ctxTenantId, ctxUserBranches, ctxRole, ctxParams } = ctx;

  const transfer = await inventoryRepo.findTransferById(ctxParams.transferId, ctxTenantId);
  if (!transfer) return { success: false, reason: 'INVENTORY_GETTRANSFER_NOTFOUND_1' };
  const involved = [transfer.from_branch_id, transfer.to_branch_id].filter(Boolean);
  const canSee = ctxRole === ROLES.DISPATCH_OFFICER
    || involved.some((id) => hasBranchAccess(id, ctxUserBranches));
  if (!canSee) return { success: false, reason: 'INVENTORY_GETTRANSFER_FORBIDDEN_2' };
  return { success: true, data: transfer };
}

async function createTransfer(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxBody } = ctx;
  const { fromBranchId, toBranchId, notes, items } = ctxBody;

  if (!fromBranchId || (ctxRole !== ROLES.DISPATCH_OFFICER && !hasBranchAccess(fromBranchId, ctxUserBranches))) {
    return { success: false, reason: 'INVENTORY_CREATETRANSFER_FORBIDDEN_1' };
  }
  const dest = await branchRepo.findById(toBranchId);
  if (!dest || dest.tenant_id !== ctxTenantId) {
    return { success: false, reason: 'INVENTORY_CREATETRANSFER_NOTFOUND_2' };
  }
  if (fromBranchId === toBranchId) {
    return { success: false, reason: 'INVENTORY_CREATETRANSFER_BADREQUEST_3' };
  }

  const resolvedItems = [];
  for (const item of items) {
    let productId = item.productId;
    if (!productId && item.sku) {
      const product = await inventoryRepo.findProductBySku(ctxTenantId, item.sku);
      if (!product) return { success: false, reason: 'INVENTORY_CREATETRANSFER_SKU_4', params: { sku: item.sku } };
      productId = product.product_id;
    }
    resolvedItems.push({ productId, quantity: item.quantity });
  }

  const transferId = await inventoryRepo.createTransfer({
    tenantId: ctxTenantId, fromBranchId, toBranchId, items: resolvedItems, notes, createdBy: ctxUserId,
  });

  const audit = { action: 'inventory.transfer_created', targetType: 'stock_transfer', targetId: transferId, changes: { fromBranchId, toBranchId, itemCount: items.length } };

  return { success: true, data: { transferId }, audit };
}

async function updateTransferStatus(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { transferId } = ctxParams;
  const { status, receivedItems } = ctxBody;

  const transfer = await inventoryRepo.findTransferById(transferId, ctxTenantId);
  if (!transfer) return { success: false, reason: 'INVENTORY_UPDATETRANSFERSTATUS_NOTFOUND_1' };

  await inventoryRepo.updateTransferStatus(transferId, ctxTenantId, {
    status, userId: ctxUserId, receivedItems,
  });

  const actionMap = { dispatched: AUDIT_ACTION.TRANSFER_DISPATCHED, received: AUDIT_ACTION.TRANSFER_RECEIVED, discrepancy_flagged: AUDIT_ACTION.DISCREPANCY_FLAGGED };
  let audit;
  if (actionMap[status]) {
    audit = { action: actionMap[status], targetType: 'stock_transfer', targetId: transferId, changes: { status } };
  }

  return { success: true, data: { transferId, status }, audit };
}

module.exports = {
  listProducts,
  listLowStock,
  getProduct,
  createProduct,
  updateProduct,
  adjustProduct,
  listMovements,
  listTransfers,
  getTransfer,
  createTransfer,
  updateTransferStatus,
};
