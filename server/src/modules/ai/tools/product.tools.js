'use strict';

const inventoryRepo = require('../../../repositories/inventory.repository');
const orderRepo = require('../../../repositories/order.repository');
const reservationRepo = require('../../../repositories/productReservation.repository');
const reservationService = require('../../inventory/productReservation.service');
const aiConfig = require('../../../config/ai');
const { availableFromOnHand } = require('../../../utils/productReservationMath');
const { fail, ok, denied, publicProduct, publicProductReservation, publicOrder } = require('./result');
const { matchCatalogue } = require('./catalogueSearch');

async function withAvailability(tenantId, rows) {
  const ids = rows.map((row) => row.product_id);
  const reservedMap = await reservationRepo.reservedByProducts(tenantId, ids);
  return rows.map((row) => {
    const onHand = Number(row.quantity || 0);
    const reserved = Number(reservedMap[row.product_id] || 0);
    return publicProduct({
      ...row,
      available: availableFromOnHand(onHand, reserved),
    });
  });
}

async function search_products(ctx, args = {}) {
  const query = String(args.query || args.product || '').trim();
  const { rows } = await inventoryRepo.findProductsByTenant(ctx.tenantId, {
    activeOnly: true,
    page: 1,
    limit: 40,
  });
  const filtered = matchCatalogue(rows, query, ['name', 'description', 'sku', 'category_name']);
  return ok(await withAvailability(ctx.tenantId, filtered));
}

async function check_product_inventory(ctx, args = {}) {
  const productId = args.productId || args.product_id;
  if (!productId) return fail('productId is required');
  const result = await reservationService.checkInventory(ctx.tenantId, productId);
  if (!result.success) return denied('Product not found for this salon');
  return ok({
    product_id: result.data.product_id,
    name: result.data.name,
    sku: result.data.sku,
    unit_price: result.data.unit_price,
    available: result.data.available,
  });
}

async function create_product_reservation(ctx, args = {}) {
  const productId = args.productId || args.product_id;
  const quantity = Number(args.quantity || 1);
  if (!productId) return fail('productId is required');
  const result = await reservationService.createReservation({
    tenantId: ctx.tenantId,
    productId,
    quantity,
    branchId: args.branchId || args.branch_id || null,
    tenantCustomerId: ctx.tenantCustomerId || null,
    conversationId: ctx.conversationId || null,
    holdMinutes: aiConfig.draftExpiryMinutes,
  });
  if (!result.success) {
    if (result.reason === 'INSUFFICIENT_STOCK') {
      return fail(`Not enough stock. Available: ${result.params?.available ?? 0}.`);
    }
    return fail(result.reason || 'Could not reserve product');
  }
  return ok(publicProductReservation(result.data));
}

async function get_order_status(ctx, args = {}) {
  if (!ctx.tenantCustomerId) {
    return ok({
      orders: [],
      note: 'I can only look up orders for an identified customer on this chat.',
    });
  }
  const orderId = args.orderId || args.order_id;
  if (orderId) {
    const order = await orderRepo.findById(orderId, ctx.tenantId);
    if (!order || order.tenant_customer_id !== ctx.tenantCustomerId) {
      return denied('Order not found for this customer');
    }
    return ok(publicOrder(order));
  }
  const { rows } = await orderRepo.findRecentByCustomer(ctx.tenantId, ctx.tenantCustomerId, {
    page: 1,
    limit: 5,
  });
  return ok({
    orders: rows.map((row) => publicOrder(row)),
  });
}

module.exports = {
  search_products,
  check_product_inventory,
  create_product_reservation,
  get_order_status,
};
