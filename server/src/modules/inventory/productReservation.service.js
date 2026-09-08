'use strict';

const db = require('../../config/database');
const inventoryRepo = require('../../repositories/inventory.repository');
const reservationRepo = require('../../repositories/productReservation.repository');
const { LIMITS } = require('../../config/constants');

function holdExpiry() {
  return new Date(Date.now() + LIMITS.PRODUCT_RESERVATION_MINUTES * 60_000);
}

function publicProductStock(product, { onHand, reserved, available }) {
  return {
    product_id: product.product_id,
    name: product.name,
    sku: product.sku || null,
    unit_price: product.unit_price,
    category_name: product.category_name || null,
    available,
    on_hand: onHand,
    reserved,
  };
}

async function checkInventory(tenantId, productId) {
  const product = await inventoryRepo.findProductById(productId);
  if (!product || product.tenant_id !== tenantId) {
    return { success: false, reason: 'PRODUCT_NOT_FOUND' };
  }
  const onHand = await reservationRepo.onHandQuantity(tenantId, productId);
  const reserved = await reservationRepo.reservedQuantity(tenantId, productId);
  const available = await reservationRepo.availableQuantity(tenantId, productId);
  return {
    success: true,
    data: publicProductStock(product, { onHand, reserved, available }),
  };
}

async function createReservation({
  tenantId,
  productId,
  quantity = 1,
  branchId = null,
  tenantCustomerId = null,
  conversationId = null,
  holdMinutes = null,
}) {
  const product = await inventoryRepo.findProductById(productId);
  if (!product || product.tenant_id !== tenantId || !Number(product.is_active)) {
    return { success: false, reason: 'PRODUCT_NOT_FOUND' };
  }
  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
    return { success: false, reason: 'INVALID_QUANTITY' };
  }

  return db.withTransaction(async (conn) => {
    await db.queryOne(
      'SELECT inventory_id, quantity FROM inventory WHERE tenant_id = ? AND product_id = ? FOR UPDATE',
      [tenantId, productId],
      conn,
    );
    const available = await reservationRepo.availableQuantity(tenantId, productId, conn);
    if (available < qty) {
      return { success: false, reason: 'INSUFFICIENT_STOCK', params: { available } };
    }
    const reservationId = await reservationRepo.create({
      tenantId,
      productId,
      branchId,
      tenantCustomerId,
      conversationId,
      quantity: qty,
      expiresAt: holdMinutes
        ? new Date(Date.now() + Number(holdMinutes) * 60_000)
        : holdExpiry(),
    }, conn);
    return {
      success: true,
      data: await reservationRepo.findById(reservationId, tenantId, conn),
    };
  });
}

async function expireDueReservations() {
  return reservationRepo.expireDue();
}

module.exports = {
  checkInventory,
  createReservation,
  expireDueReservations,
};
