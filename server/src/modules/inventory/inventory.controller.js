'use strict';

const inventoryService = require('./inventory.service');
const { auditLog } = require('../../middleware/auditLogger');
const response = require('../../utils/response');

const FAILURE = {
  INVENTORY_GETPRODUCT_NOTFOUND_1: (r) => response.notFound(r.res, 'Product not found'),
  INVENTORY_CATEGORY_EXISTS: (r) => response.conflict(r.res, 'A product category with this name already exists'),
  INVENTORY_PRODUCT_CATEGORY_INVALID: (r) => response.badRequest(r.res, 'Select a valid product category'),
  INVENTORY_PRODUCT_BRANCH_INVALID: (r) => response.badRequest(r.res, 'Select a branch assigned to this user'),
  INVENTORY_PRODUCT_BRANCH_REQUIRED: (r) => response.badRequest(r.res, 'Select a branch for the opening stock'),
  INVENTORY_UPDATEPRODUCT_NOTFOUND_1: (r) => response.notFound(r.res, 'Product not found'),
  INVENTORY_ADJUSTPRODUCT_NOTFOUND_1: (r) => response.notFound(r.res, 'Product not found'),
  INVENTORY_ADJUSTPRODUCT_FORBIDDEN_2: (r) => response.forbidden(r.res, 'Branch access denied'),
  INVENTORY_GETTRANSFER_NOTFOUND_1: (r) => response.notFound(r.res, 'Transfer not found'),
  INVENTORY_CREATETRANSFER_FORBIDDEN_1: (r) => response.forbidden(r.res, 'You can only transfer stock from your assigned branches'),
  INVENTORY_CREATETRANSFER_NOTFOUND_2: (r) => response.notFound(r.res, 'Destination branch not found'),
  INVENTORY_CREATETRANSFER_BADREQUEST_3: (r) => response.badRequest(r.res, 'From and to branches must be different'),
  INVENTORY_CREATETRANSFER_SKU_4: (r) => response.badRequest(r.res, `No product found for code ${r.params.sku}`),
  INVENTORY_CREATETRANSFER_PRODUCT_5: (r) => response.badRequest(r.res, 'A selected product is not available in this tenant'),
  INVENTORY_GETTRANSFER_FORBIDDEN_2: (r) => response.forbidden(r.res, 'Transfer is outside your branches'),
  INVENTORY_UPDATETRANSFERSTATUS_NOTFOUND_1: (r) => response.notFound(r.res, 'Transfer not found'),
  INVENTORY_UPDATETRANSFERSTATUS_FORBIDDEN_2: (r) => response.forbidden(r.res, 'Only a dispatch officer can dispatch stock, and only a manager or owner can confirm receipt at an assigned branch'),
  INVENTORY_TRANSFER_SCAN_UNKNOWN: (r) => response.badRequest(r.res, `Code ${r.params.code} is not part of this transfer`),
  INVENTORY_TRANSFER_SCAN_MISMATCH: (r) => response.badRequest(r.res, 'Scan the exact product quantities listed on this transfer before dispatch'),
  INVENTORY_TRANSFER_RECEIVED_EXCESS: (r) => response.badRequest(r.res, 'Received quantities cannot exceed the dispatched quantities'),
};

function sendFailure(res, result) {
  const handler = FAILURE[result.reason];
  if (!handler) throw new Error(`Unknown service failure reason: ${result.reason}`);
  return handler({ res, ...result });
}

async function listProducts(req, res) {
  const result = await inventoryService.listProducts({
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

async function listProductCategories(req, res) {
  const result = await inventoryService.listProductCategories({ ctxTenantId: req.tenant?.tenantId });
  return response.success(res, result.data);
}

async function createProductCategory(req, res) {
  const result = await inventoryService.createProductCategory({ ctxTenantId: req.tenant?.tenantId, ctxBody: req.body });
  if (!result.success) return sendFailure(res, result);
  return response.created(res, result.data);
}

async function listLowStock(req, res) {
  const result = await inventoryService.listLowStock({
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

async function getProduct(req, res) {
  const result = await inventoryService.getProduct({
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

async function createProduct(req, res) {
  const result = await inventoryService.createProduct({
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

async function updateProduct(req, res) {
  const result = await inventoryService.updateProduct({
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

async function adjustProduct(req, res) {
  const result = await inventoryService.adjustProduct({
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

async function listMovements(req, res) {
  const result = await inventoryService.listMovements({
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

async function listTransfers(req, res) {
  const result = await inventoryService.listTransfers({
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

async function getTransfer(req, res) {
  const result = await inventoryService.getTransfer({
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

async function createTransfer(req, res) {
  const result = await inventoryService.createTransfer({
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

async function updateTransferStatus(req, res) {
  const result = await inventoryService.updateTransferStatus({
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
  listProductCategories,
  createProductCategory,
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
