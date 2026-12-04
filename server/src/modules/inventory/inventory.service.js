'use strict';

const { AUDIT_ACTION, ROLES } = require('../../config/constants');
const inventoryRepo = require('../../repositories/inventory.repository');
const branchRepo = require('../../repositories/branch.repository');
const { hasBranchAccess, resolveScopedBranchIds } = require('../../utils/branchAccess');

async function listProducts(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  if (Array.isArray(ctxUserBranches) && !ctxQuery.branchId) {
    if (!ctxUserBranches.length) return { success: false, reason: 'INVENTORY_PRODUCT_BRANCH_INVALID' };
    ctxQuery.branchId = ctxUserBranches[0];
  }

  if (ctxQuery.branchId && !hasBranchAccess(ctxQuery.branchId, ctxUserBranches)) {
    return { success: false, reason: 'INVENTORY_PRODUCT_BRANCH_INVALID' };
  }
  if (ctxQuery.branchId) {
    const branch = await branchRepo.findById(ctxQuery.branchId);
    if (!branch || branch.tenant_id !== ctxTenantId) return { success: false, reason: 'INVENTORY_PRODUCT_BRANCH_INVALID' };
  }
  const { rows, total, summary } = await inventoryRepo.findProductsByTenant(ctxTenantId, ctxQuery);
  return { success: true, data: rows, meta: { total, page: ctxQuery.page, limit: ctxQuery.limit, summary } };
}

async function listProductCategories(ctx) {
  const rows = await inventoryRepo.listProductCategories(ctx.ctxTenantId);
  return { success: true, data: rows };
}

async function createProductCategory(ctx) {
  const existing = (await inventoryRepo.listProductCategories(ctx.ctxTenantId))
    .find((item) => item.name.toLowerCase() === ctx.ctxBody.name.trim().toLowerCase());
  if (existing) return { success: false, reason: 'INVENTORY_CATEGORY_EXISTS' };
  const categoryId = await inventoryRepo.createProductCategory(ctx.ctxTenantId, ctx.ctxBody);
  return { success: true, data: { categoryId } };
}

async function listLowStock(ctx) {
  const { ctxTenantId, ctxUserBranches } = ctx;
  const branchIds = resolveScopedBranchIds(undefined, ctxUserBranches);
  const products = await inventoryRepo.getLowStockProducts(ctxTenantId, branchIds);
  return { success: true, data: products };
}

async function getProduct(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const product = await inventoryRepo.findProductById(ctxParams.productId);
  if (!product || product.tenant_id !== ctxTenantId) return { success: false, reason: 'INVENTORY_GETPRODUCT_NOTFOUND_1' };
  if (Array.isArray(ctxUserBranches)) {
    product.stockByBranch = product.stockByBranch.filter((row) => ctxUserBranches.includes(row.branch_id));
    product.quantity = product.stockByBranch.reduce((sum, row) => sum + Number(row.quantity), 0);
    product.low_stock_threshold = product.stockByBranch[0]?.low_stock_threshold ?? 10;
  }
  return { success: true, data: product };
}

async function createProduct(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  if (ctxBody.categoryId && !await inventoryRepo.findProductCategoryById(ctxBody.categoryId, ctxTenantId)) {
    return { success: false, reason: 'INVENTORY_PRODUCT_CATEGORY_INVALID' };
  }
  if (ctxBody.branchId) {
    const branch = await branchRepo.findById(ctxBody.branchId);
    if (!branch || branch.tenant_id !== ctxTenantId) return { success: false, reason: 'INVENTORY_PRODUCT_BRANCH_INVALID' };
    if (!hasBranchAccess(ctxBody.branchId, ctxUserBranches)) return { success: false, reason: 'INVENTORY_PRODUCT_BRANCH_INVALID' };
  } else if (Number(ctxBody.initialQuantity || 0) > 0) {
    const assigned = resolveScopedBranchIds(undefined, ctxUserBranches);
    if (Array.isArray(assigned) && assigned.length === 1) ctxBody.branchId = assigned[0];
    else return { success: false, reason: 'INVENTORY_PRODUCT_BRANCH_REQUIRED' };
  }

  const productId = await inventoryRepo.createProduct({ tenantId: ctxTenantId, createdBy: ctxUserId, ...ctxBody });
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
  if (ctxBody.categoryId && !await inventoryRepo.findProductCategoryById(ctxBody.categoryId, ctxTenantId)) {
    return { success: false, reason: 'INVENTORY_PRODUCT_CATEGORY_INVALID' };
  }
  if (ctxBody.imageUrls !== undefined) fields.image_urls = ctxBody.imageUrls;

  await inventoryRepo.updateProduct(productId, ctxTenantId, fields);
  return { success: true, data: { productId, updated: true } };
}

async function adjustProduct(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { productId } = ctxParams;
  const { movementType, quantity, notes } = ctxBody;
  let { branchId } = ctxBody;

  const product = await inventoryRepo.findProductById(productId);
  if (!product || product.tenant_id !== ctxTenantId) return { success: false, reason: 'INVENTORY_ADJUSTPRODUCT_NOTFOUND_1' };

  if (Array.isArray(ctxUserBranches) && !branchId) {
    if (ctxUserBranches.length === 1) branchId = ctxUserBranches[0];
    else return { success: false, reason: 'INVENTORY_ADJUSTPRODUCT_FORBIDDEN_2' };
  }
  if (branchId && !hasBranchAccess(branchId, ctxUserBranches)) return { success: false, reason: 'INVENTORY_ADJUSTPRODUCT_FORBIDDEN_2' };
  if (branchId) {
    const branch = await branchRepo.findById(branchId);
    if (!branch || branch.tenant_id !== ctxTenantId) return { success: false, reason: 'INVENTORY_ADJUSTPRODUCT_FORBIDDEN_2' };
  }

  const result = await inventoryRepo.adjustStock({
    tenantId: ctxTenantId, productId, branchId: branchId ?? null,
    movementType, quantity, notes, createdBy: ctxUserId,
  });

  const audit = { action: 'inventory.stock_adjusted', targetType: 'product', targetId: productId, changes: { movementType, quantity, quantityBefore: result.quantityBefore, quantityAfter: result.quantityAfter } };

  return { success: true, data: result, audit };
}

async function listMovements(ctx) {
  const { ctxTenantId, ctxUserBranches, ctxQuery } = ctx;

  if (Array.isArray(ctxUserBranches) && !ctxQuery.branchId) {
    if (!ctxUserBranches.length) return { success: false, reason: 'INVENTORY_ADJUSTPRODUCT_FORBIDDEN_2' };
    ctxQuery.branchId = ctxUserBranches[0];
  }
  if (ctxQuery.branchId && !hasBranchAccess(ctxQuery.branchId, ctxUserBranches)) return { success: false, reason: 'INVENTORY_ADJUSTPRODUCT_FORBIDDEN_2' };
  if (ctxQuery.branchId) {
    const branch = await branchRepo.findById(ctxQuery.branchId);
    if (!branch || branch.tenant_id !== ctxTenantId) return { success: false, reason: 'INVENTORY_ADJUSTPRODUCT_FORBIDDEN_2' };
  }

  const { rows, total } = await inventoryRepo.getMovements(ctxTenantId, ctxQuery);
  return { success: true, data: rows, meta: { total, page: ctxQuery.page, limit: ctxQuery.limit } };
}

async function listTransfers(ctx) {
  const { ctxTenantId, ctxUserBranches, ctxRole, ctxQuery } = ctx;
  const branchIds = resolveScopedBranchIds(undefined, ctxUserBranches);
  const { rows, total, summary } = await inventoryRepo.findTransfersByTenant(ctxTenantId, { ...ctxQuery, branchIds });
  return { success: true, data: rows, meta: { total, page: ctxQuery.page, limit: ctxQuery.limit, summary } };
}

async function getTransfer(ctx) {
  const { ctxTenantId, ctxUserBranches, ctxRole, ctxParams } = ctx;

  const transfer = await inventoryRepo.findTransferById(ctxParams.transferId, ctxTenantId);
  if (!transfer) return { success: false, reason: 'INVENTORY_GETTRANSFER_NOTFOUND_1' };
  const involved = [transfer.from_branch_id, transfer.to_branch_id].filter(Boolean);
  const canSee = involved.some((id) => hasBranchAccess(id, ctxUserBranches));
  if (!canSee) return { success: false, reason: 'INVENTORY_GETTRANSFER_FORBIDDEN_2' };
  return { success: true, data: transfer };
}

async function createTransfer(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxBody } = ctx;
  const { fromBranchId, toBranchId, notes, items } = ctxBody;

  if (!fromBranchId || !hasBranchAccess(fromBranchId, ctxUserBranches)) {
    return { success: false, reason: 'INVENTORY_CREATETRANSFER_FORBIDDEN_1' };
  }
  const source = await branchRepo.findById(fromBranchId);
  if (!source || source.tenant_id !== ctxTenantId) return { success: false, reason: 'INVENTORY_CREATETRANSFER_NOTFOUND_2' };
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
    const product = await inventoryRepo.findProductById(productId);
    if (!product || product.tenant_id !== ctxTenantId) return { success: false, reason: 'INVENTORY_CREATETRANSFER_PRODUCT_5' };
    resolvedItems.push({ productId, quantity: item.quantity });
  }

  const transferId = await inventoryRepo.createTransfer({
    tenantId: ctxTenantId, fromBranchId, toBranchId, items: resolvedItems, notes, createdBy: ctxUserId,
  });

  const audit = { action: 'inventory.transfer_created', targetType: 'stock_transfer', targetId: transferId, changes: { fromBranchId, toBranchId, itemCount: items.length } };

  return { success: true, data: { transferId }, audit };
}

async function updateTransferStatus(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxBody } = ctx;

  const { transferId } = ctxParams;
  const { status, scannedCodes } = ctxBody;

  const transfer = await inventoryRepo.findTransferById(transferId, ctxTenantId);
  if (!transfer) return { success: false, reason: 'INVENTORY_UPDATETRANSFERSTATUS_NOTFOUND_1' };

  if (status === 'dispatched' && ctxRole !== ROLES.DISPATCH_OFFICER) {
    return { success: false, reason: 'INVENTORY_UPDATETRANSFERSTATUS_FORBIDDEN_2' };
  }
  if (status === 'received' && ![ROLES.OWNER, ROLES.MANAGER].includes(ctxRole)) {
    return { success: false, reason: 'INVENTORY_UPDATETRANSFERSTATUS_FORBIDDEN_2' };
  }
  const relevantBranch = status === 'dispatched' ? transfer.from_branch_id : transfer.to_branch_id;
  if (!hasBranchAccess(relevantBranch, ctxUserBranches)) {
    return { success: false, reason: 'INVENTORY_UPDATETRANSFERSTATUS_FORBIDDEN_2' };
  }
  const expected = new Map(transfer.items.map((item) => [item.item_id, Number(item.quantity_sent)]));
  const byCode = new Map();
  for (const item of transfer.items) {
    const code = String(item.sku || item.product_id).trim().toLowerCase();
    byCode.set(code, item);
  }
  const counts = new Map();
  for (const rawCode of scannedCodes) {
    const code = String(rawCode).trim().toLowerCase();
    const item = byCode.get(code);
    if (!item) return { success: false, reason: 'INVENTORY_TRANSFER_SCAN_UNKNOWN', params: { code: rawCode } };
    counts.set(item.item_id, (counts.get(item.item_id) || 0) + 1);
  }
  if (status === 'dispatched') {
    const exactMatch = transfer.items.every((item) => (counts.get(item.item_id) || 0) === expected.get(item.item_id));
    if (!exactMatch) return { success: false, reason: 'INVENTORY_TRANSFER_SCAN_MISMATCH' };
  } else {
    const overReceived = transfer.items.some((item) => (counts.get(item.item_id) || 0) > expected.get(item.item_id));
    if (overReceived) return { success: false, reason: 'INVENTORY_TRANSFER_RECEIVED_EXCESS' };
  }
  const receivedItems = transfer.items.map((item) => ({
    itemId: item.item_id,
    quantityReceived: counts.get(item.item_id) || 0,
  }));
  const finalStatus = await inventoryRepo.processTransferScan(transferId, ctxTenantId, {
    status, userId: ctxUserId, receivedItems,
  });

  const actionMap = { dispatched: AUDIT_ACTION.TRANSFER_DISPATCHED, received: AUDIT_ACTION.TRANSFER_RECEIVED, discrepancy_flagged: AUDIT_ACTION.DISCREPANCY_FLAGGED };
  let audit;
  if (actionMap[finalStatus]) {
    audit = { action: actionMap[finalStatus], targetType: 'stock_transfer', targetId: transferId, changes: { status: finalStatus } };
  }

  return { success: true, data: { transferId, status: finalStatus }, audit };
}

module.exports = {
  listProducts,
  listProductCategories,
  createProductCategory,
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
