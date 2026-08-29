'use strict';

const orderRepo     = require('../../repositories/order.repository');
const customerRepo  = require('../../repositories/customer.repository');
const inventoryRepo = require('../../repositories/inventory.repository');
const db            = require('../../config/database');
const notifyEvents  = require('../../utils/notifyEvents');

function hasBranchAccess(branchId, userBranches) {
  return userBranches === null || userBranches.includes(branchId);
}

async function listOrders(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { branchId, status, orderType, page, limit } = ctxQuery;
  const resolvedBranchId = branchId && hasBranchAccess(branchId, ctxUserBranches) ? branchId : undefined;
  const { rows, total } = await orderRepo.findByTenant(ctxTenantId, { branchId: resolvedBranchId, status, orderType, page, limit });
  return { success: true, data: rows, meta: { total, page, limit } };
}

async function getOrder(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const order = await orderRepo.findById(ctxParams.orderId, ctxTenantId);
  if (!order) return { success: false, reason: 'ORDERS_GETORDER_NOTFOUND_1' };
  if (!hasBranchAccess(order.branch_id, ctxUserBranches)) return { success: false, reason: 'ORDERS_GETORDER_FORBIDDEN_2' };
  return { success: true, data: order };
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
    if (product.quantity < item.quantity) {
      return { success: false, reason: 'ORDERS_CREATEORDER_CONFLICT_3', params: { product: product } };
    }
  }

  
  const identity = await customerRepo.findOrCreateGlobalIdentity({ name: customerName, phone: customerPhone, email: customerEmail });
  const tc       = await customerRepo.findOrCreateTenantCustomer({ ctxTenantId, customerId: identity.customer_id });
  if (tc.status === 'blocked') return { success: false, reason: 'ORDERS_CREATEORDER_FORBIDDEN_4' };


  const result = await db.withTransaction(async (conn) => {
    const orderResult = await orderRepo.create({
      ctxTenantId, branchId, tenantCustomerId: tc.tenant_customer_id,
      orderType, deliveryAddress, discountAmount, notes, items, createdBy: ctxUserId,
    });

 
    for (const item of items) {
      await inventoryRepo.adjustStock({
        ctxTenantId, productId: item.productId, branchId,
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
    out_for_delivery: ['completed','cancelled'],
    completed:        [],
    cancelled:        [],
    refunded:         [],
  };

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

  await orderRepo.updateStatus(orderId, ctxTenantId, { status, userId: ctxUserId, reason });
  notifyEvents.onOrderStatusChanged({
    orderId,
    tenantCustomerId: order.tenant_customer_id,
    branchName:       order.branch_name,
  }, status, ctxTenantId).catch(() => {});

  return { success: true, data: { orderId, status } };
}

module.exports = {
  listOrders,
  getOrder,
  createOrder,
  updateOrderStatus,
};
