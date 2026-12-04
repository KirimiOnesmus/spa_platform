'use strict';

const orderService = require('./order.service');
const response = require('../../utils/response');

const FAILURE = {
  ORDERS_GETORDER_NOTFOUND_1: (r) => response.notFound(r.res, 'Order not found'),
  ORDERS_GETORDER_FORBIDDEN_2: (r) => response.forbidden(r.res, 'Branch access denied'),
  ORDERS_CREATEORDER_FORBIDDEN_1: (r) => response.forbidden(r.res, 'Branch access denied'),
  ORDERS_CREATEORDER_BADREQUEST_2: (r) => response.badRequest(r.res, `Product ${r.params.item.productId} not found`),
  ORDERS_CREATEORDER_CONFLICT_3: (r) => response.conflict(r.res, `Insufficient stock for ${r.params.product.name}. Available: ${r.params.product.quantity}`),
  ORDERS_CREATEORDER_FORBIDDEN_4: (r) => response.forbidden(r.res, 'Customer is blocked'),
  ORDERS_UPDATEORDERSTATUS_NOTFOUND_1: (r) => response.notFound(r.res, 'Order not found'),
  ORDERS_UPDATEORDERSTATUS_FORBIDDEN_2: (r) => response.forbidden(r.res, 'Branch access denied'),
  ORDERS_UPDATEORDERSTATUS_BADREQUEST_3: (r) => response.badRequest(r.res, `Cannot transition from ${r.params.order.status} to ${r.params.status}`),
  ORDERS_UPDATEORDERSTATUS_DISPATCHED_4: (r) => response.badRequest(r.res, 'This order has already been dispatched and cannot be cancelled'),
  ORDERS_RELEASE_FORBIDDEN_1: (r) => response.forbidden(r.res, 'Only a manager or owner can release orders'),
  ORDERS_RELEASE_TOO_EARLY: (r) => response.badRequest(r.res, 'Orders can be released from 3:30pm EAT'),
  ORDERS_RELEASE_BAD_DISPATCH: (r) => response.badRequest(r.res, 'Select a dispatch officer from this salon'),
  ORDERS_PICKUP_SCAN_MISMATCH: (r) => response.badRequest(r.res, 'Scanned codes do not match the items on this order'),
  ORDERS_HANDOFF_NOT_READY: (r) => response.badRequest(r.res, 'Scan every item at the branch before handing off to a courier'),
};

function sendFailure(res, result) {
  const handler = FAILURE[result.reason];
  if (!handler) throw new Error(`Unknown service failure reason: ${result.reason}`);
  return handler({ res, ...result });
}

async function listOrders(req, res) {
  const result = await orderService.listOrders({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });

  if (!result.success) return sendFailure(res, result);
  return response.paginated(res, result.data, result.meta);
}

async function getOrder(req, res) {
  const result = await orderService.getOrder({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });

  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

async function listOrderItems(req, res) {
  const result = await orderService.listOrderItems({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
  });
  if (!result.success) return sendFailure(res, result);
  return response.paginated(res, result.data, result.meta);
}

async function createOrder(req, res) {
  const result = await orderService.createOrder({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });

  if (!result.success) return sendFailure(res, result);
  return response.created(res, result.data);
}

async function updateOrderStatus(req, res) {
  const result = await orderService.updateOrderStatus({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });

  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

function ctx(req) {
  return {
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  };
}

async function releaseOrder(req, res) {
  const result = await orderService.releaseOrder(ctx(req));
  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

async function pickupScan(req, res) {
  const result = await orderService.pickupScan(ctx(req));
  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

async function handoffCourier(req, res) {
  const result = await orderService.handoffCourier(ctx(req));
  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

module.exports = {
  listOrders,
  getOrder,
  listOrderItems,
  createOrder,
  updateOrderStatus,
  releaseOrder,
  pickupScan,
  handoffCourier,
};
