'use strict';

const orderRepo     = require('../../repositories/order.repository');
const customerRepo  = require('../../repositories/customer.repository');
const inventoryRepo = require('../../repositories/inventory.repository');
const reservationRepo = require('../../repositories/productReservation.repository');
const userRepo      = require('../../repositories/user.repository');
const db            = require('../../config/database');
const notifyEvents  = require('../../utils/notifyEvents');
const { hasBranchAccess, resolveScopedBranchIds } = require('../../utils/branchAccess');
const { ROLES } = require('../../config/constants');

function nairobiNow() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Nairobi',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const hour = Number(parts.find((p) => p.type === 'hour')?.value || 0);
  const minute = Number(parts.find((p) => p.type === 'minute')?.value || 0);
  return { hour, minute };
}

function isReleaseWindowOpen() {
  const { hour, minute } = nairobiNow();
  return hour > 15 || (hour === 15 && minute >= 30);
}

function codesMatchItems(codes, items) {
  const expected = new Map(items.map((item) => [
    String(item.sku || item.product_id).trim().toLowerCase(), Number(item.quantity || 1),
  ]));
  const got = new Map();
  for (const rawCode of codes) {
    const code = String(rawCode).trim().toLowerCase();
    if (!expected.has(code)) return false;
    got.set(code, (got.get(code) || 0) + 1);
  }
  return got.size === expected.size && [...expected].every(([code, count]) => got.get(code) === count);
}

async function listOrders(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxQuery } = ctx;

  const { branchId, status, orderType, search, page, limit } = ctxQuery;
  const assignedDispatchId = ctxRole === ROLES.DISPATCH_OFFICER ? ctxUserId : undefined;
  // Dispatch officers collect and drop at every branch. Do not hide assigned
  // orders just because the officer is not on that branch's assignment list.
  const branchIds = ctxRole === ROLES.DISPATCH_OFFICER
    ? null
    : resolveScopedBranchIds(branchId, ctxUserBranches);
  const { rows, total, summary } = await orderRepo.findByTenant(ctxTenantId, {
    branchIds, status, orderType, assignedDispatchId, search, page, limit,
  });
  return { success: true, data: rows, meta: { total, page, limit, summary } };
}

async function getOrder(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const order = await orderRepo.findById(ctxParams.orderId, ctxTenantId, { includeItems: ctxQuery.includeItems !== 'false' });
  if (!order) return { success: false, reason: 'ORDERS_GETORDER_NOTFOUND_1' };
  const assignedToMe = ctxRole === ROLES.DISPATCH_OFFICER && order.assigned_dispatch_id === ctxUserId;
  if (!assignedToMe && !hasBranchAccess(order.branch_id, ctxUserBranches)) {
    return { success: false, reason: 'ORDERS_GETORDER_FORBIDDEN_2' };
  }
  return { success: true, data: order };
}

async function listOrderItems(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery } = ctx;
  const order = await orderRepo.findAccessById(ctxParams.orderId, ctxTenantId);
  if (!order) return { success: false, reason: 'ORDERS_GETORDER_NOTFOUND_1' };
  const assignedToMe = ctxRole === ROLES.DISPATCH_OFFICER && order.assigned_dispatch_id === ctxUserId;
  if (!assignedToMe && !hasBranchAccess(order.branch_id, ctxUserBranches)) return { success: false, reason: 'ORDERS_GETORDER_FORBIDDEN_2' };
  const { rows, total } = await orderRepo.findOrderItems(ctxParams.orderId, ctxTenantId, ctxQuery);
  return { success: true, data: rows, meta: { total, page: ctxQuery.page, limit: ctxQuery.limit } };
}

async function createOrder(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { branchId, customerPhone, customerName, customerEmail,
          orderType, deliveryAddress, discountAmount, notes, items } = ctxBody;

  if (!hasBranchAccess(branchId, ctxUserBranches)) return { success: false, reason: 'ORDERS_CREATEORDER_FORBIDDEN_1' };

 
  for (const item of items) {
    const product = await inventoryRepo.findProductById(item.productId);
    if (!product || product.tenant_id !== ctxTenantId) {
      return { success: false, reason: 'ORDERS_CREATEORDER_BADREQUEST_2', params: { item: item } };
    }
    const available = await reservationRepo.availableQuantity(ctxTenantId, item.productId);
    if (available < item.quantity) {
      return { success: false, reason: 'ORDERS_CREATEORDER_CONFLICT_3', params: { product, available } };
    }
  }

  
  const identity = await customerRepo.findOrCreateGlobalIdentity({ name: customerName, phone: customerPhone, email: customerEmail });
  const tc       = await customerRepo.findOrCreateTenantCustomer({ tenantId: ctxTenantId, customerId: identity.customer_id });
  if (tc.status === 'blocked') return { success: false, reason: 'ORDERS_CREATEORDER_FORBIDDEN_4' };


  const result = await db.withTransaction(async (conn) => {
    const orderResult = await orderRepo.create({
      tenantId: ctxTenantId, branchId, tenantCustomerId: tc.tenant_customer_id,
      orderType, deliveryAddress, discountAmount, notes, items, createdBy: ctxUserId,
    });

 
    for (const item of items) {
      await inventoryRepo.adjustStock({
        tenantId: ctxTenantId, productId: item.productId, branchId,
        movementType: 'sale', quantity: -item.quantity,
        referenceType: 'order', referenceId: orderResult.orderId,
        createdBy: ctxUserId,
      });
    }

    return orderResult;
  });


  notifyEvents.onOrderPlaced({
    orderId:          result.orderId,
    tenantCustomerId: tc.tenant_customer_id,
    totalAmount:      result.totalAmount,
    branchName:       branchId,
    orderType,
  }, ctxTenantId).catch(() => {});

  return { success: true, data: result };
}

async function updateOrderStatus(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { orderId } = ctxParams;
  const { status, reason } = ctxBody;

  const order = await orderRepo.findById(orderId, ctxTenantId);
  if (!order) return { success: false, reason: 'ORDERS_UPDATEORDERSTATUS_NOTFOUND_1' };
  if (!hasBranchAccess(order.branch_id, ctxUserBranches)) return { success: false, reason: 'ORDERS_UPDATEORDERSTATUS_FORBIDDEN_2' };


  const transitions = {
    pending_payment:  ['confirmed','cancelled'],
    confirmed:        ['preparing','cancelled'],
    preparing:        ['ready_for_pickup','cancelled'],
    ready_for_pickup: ['out_for_delivery','completed','cancelled'],
    out_for_delivery: ['in_transit','completed'],
    in_transit:       ['completed','returned'],
    completed:        [],
    cancelled:        [],
    refunded:         [],
    returned:         [],
  };

  if (status === 'cancelled' && ['out_for_delivery', 'in_transit', 'completed', 'cancelled', 'refunded', 'returned'].includes(order.status)) {
    return { success: false, reason: 'ORDERS_UPDATEORDERSTATUS_DISPATCHED_4', params: { order, status } };
  }

  if (!transitions[order.status]?.includes(status)) {
    return { success: false, reason: 'ORDERS_UPDATEORDERSTATUS_BADREQUEST_3', params: { order: order, status: status } };
  }


  if (status === 'cancelled' && order.status !== 'pending_payment') {
    for (const item of order.items) {
      await inventoryRepo.adjustStock({
        tenantId: ctxTenantId, productId: item.product_id, branchId: order.branch_id,
        movementType: 'return', quantity: item.quantity,
        referenceType: 'order', referenceId: orderId, createdBy: ctxUserId,
      });
    }
  }

  await orderRepo.updateStatus(orderId, ctxTenantId, { status, userId: ctxUserId, reason, previousStatus: order.status });
  notifyEvents.onOrderStatusChanged({
    orderId,
    tenantCustomerId: order.tenant_customer_id,
    branchName:       order.branch_name,
  }, status, ctxTenantId).catch(() => {});

  return { success: true, data: { orderId, status } };
}

async function releaseOrder(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxBody } = ctx;
  if (![ROLES.OWNER, ROLES.MANAGER, ROLES.SYSTEM_ADMIN].includes(ctxRole)) {
    return { success: false, reason: 'ORDERS_RELEASE_FORBIDDEN_1' };
  }
  if (!isReleaseWindowOpen()) {
    return { success: false, reason: 'ORDERS_RELEASE_TOO_EARLY' };
  }

  const order = await orderRepo.findById(ctxParams.orderId, ctxTenantId);
  if (!order) return { success: false, reason: 'ORDERS_GETORDER_NOTFOUND_1' };
  if (!hasBranchAccess(order.branch_id, ctxUserBranches)) return { success: false, reason: 'ORDERS_GETORDER_FORBIDDEN_2' };
  if (!['confirmed', 'preparing', 'ready_for_pickup'].includes(order.status)) {
    return { success: false, reason: 'ORDERS_UPDATEORDERSTATUS_BADREQUEST_3', params: { order, status: 'out_for_delivery' } };
  }

  const officer = await userRepo.findById(ctxBody.dispatchUserId);
  if (!officer || officer.tenant_id !== ctxTenantId || officer.role !== ROLES.DISPATCH_OFFICER) {
    return { success: false, reason: 'ORDERS_RELEASE_BAD_DISPATCH' };
  }

  await orderRepo.updateFulfillment(order.order_id, ctxTenantId, {
    assigned_dispatch_id: officer.user_id,
    released_at: new Date(),
    dispatched_at: new Date(),
    dispatched_by: ctxUserId,
  });
  await orderRepo.updateStatus(order.order_id, ctxTenantId, {
    status: 'out_for_delivery',
    userId: ctxUserId,
    reason: 'Released to dispatch',
    previousStatus: order.status,
  });
  notifyEvents.onOrderStatusChanged({
    orderId: order.order_id,
    tenantCustomerId: order.tenant_customer_id,
    branchName: order.branch_name,
  }, 'out_for_delivery', ctxTenantId).catch(() => {});

  return { success: true, data: { orderId: order.order_id, status: 'out_for_delivery', assignedDispatchId: officer.user_id } };
}

async function pickupScan(ctx) {
  const { ctxTenantId, ctxUserId, ctxRole, ctxParams, ctxBody } = ctx;
  const order = await orderRepo.findById(ctxParams.orderId, ctxTenantId);
  if (!order) return { success: false, reason: 'ORDERS_GETORDER_NOTFOUND_1' };
  if (ctxRole === ROLES.DISPATCH_OFFICER && order.assigned_dispatch_id !== ctxUserId) {
    return { success: false, reason: 'ORDERS_GETORDER_FORBIDDEN_2' };
  }
  if (order.status !== 'out_for_delivery') {
    return { success: false, reason: 'ORDERS_UPDATEORDERSTATUS_BADREQUEST_3', params: { order, status: 'out_for_delivery' } };
  }
  if (!codesMatchItems(ctxBody.codes, order.items || [])) {
    return { success: false, reason: 'ORDERS_PICKUP_SCAN_MISMATCH' };
  }
  await orderRepo.updateFulfillment(order.order_id, ctxTenantId, { pickup_verified_at: new Date() });
  return { success: true, data: { orderId: order.order_id, pickupVerified: true } };
}

async function handoffCourier(ctx) {
  const { ctxTenantId, ctxUserId, ctxRole, ctxParams, ctxBody } = ctx;
  const order = await orderRepo.findById(ctxParams.orderId, ctxTenantId);
  if (!order) return { success: false, reason: 'ORDERS_GETORDER_NOTFOUND_1' };
  if (ctxRole === ROLES.DISPATCH_OFFICER && order.assigned_dispatch_id !== ctxUserId) {
    return { success: false, reason: 'ORDERS_GETORDER_FORBIDDEN_2' };
  }
  if (order.status !== 'out_for_delivery' || !order.pickup_verified_at) {
    return { success: false, reason: 'ORDERS_HANDOFF_NOT_READY' };
  }
  await orderRepo.updateFulfillment(order.order_id, ctxTenantId, {
    courier_name: ctxBody.courierName,
    courier_notes: ctxBody.courierNotes || null,
  });
  await orderRepo.updateStatus(order.order_id, ctxTenantId, {
    status: 'in_transit',
    userId: ctxUserId,
    reason: `Handoff to ${ctxBody.courierName}`,
    previousStatus: order.status,
  });
  notifyEvents.onOrderInTransit({
    orderId: order.order_id,
    tenantCustomerId: order.tenant_customer_id,
    courierName: ctxBody.courierName,
  }, ctxTenantId).catch(() => {});
  return { success: true, data: { orderId: order.order_id, status: 'in_transit', courierName: ctxBody.courierName } };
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
