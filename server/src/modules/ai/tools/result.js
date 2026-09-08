'use strict';

const aiConfig = require('../../../config/ai');
const { AI_TOOL_STATUS } = require('../../../config/constants');

function fail(error) {
  return { error, status: AI_TOOL_STATUS.ERROR };
}

function ok(data) {
  return { data, status: AI_TOOL_STATUS.OK };
}

function denied(error) {
  return { error, status: AI_TOOL_STATUS.DENIED };
}

function publicService(row) {
  if (!row) return null;
  return {
    service_id: row.service_id,
    name: row.name,
    description: row.description,
    duration_minutes: row.duration_minutes,
    base_price: row.base_price,
    deposit_required: row.deposit_required,
    deposit_amount: row.deposit_amount,
    category_name: row.category_name || null,
  };
}

function publicBranch(row) {
  if (!row) return null;
  return {
    branch_id: row.branch_id,
    name: row.name,
    address: row.address,
    town: row.town || null,
    phone: row.phone,
    email: row.email,
    description: row.description || null,
    timezone: row.timezone,
    location_type: row.location_type || null,
  };
}

function publicHold(row) {
  if (!row) return null;
  return {
    hold_id: row.hold_id,
    status: row.status,
    service_name: row.service_name,
    staff_name: row.staff_name,
    branch_name: row.branch_name,
    scheduled_date: row.scheduled_date,
    scheduled_time: row.scheduled_time,
    duration_minutes: row.duration_minutes,
    expires_at: row.expires_at,
    appointment_id: row.appointment_id || null,
  };
}

function publicProduct(row) {
  if (!row) return null;
  return {
    product_id: row.product_id,
    name: row.name,
    sku: row.sku || null,
    description: row.description || null,
    unit_price: row.unit_price,
    category_name: row.category_name || null,
    available: row.available,
  };
}

function publicProductReservation(row) {
  if (!row) return null;
  return {
    reservation_id: row.reservation_id,
    product_id: row.product_id,
    product_name: row.product_name,
    sku: row.sku || null,
    quantity: row.quantity,
    unit_price: row.unit_price,
    status: row.status,
    expires_at: row.expires_at,
    hold_minutes: aiConfig.draftExpiryMinutes,
    confirmed: false,
    paid: false,
    note: `This holds stock for ${aiConfig.draftExpiryMinutes} minutes. It is not a paid order.`,
  };
}

function publicOrder(row) {
  if (!row) return null;
  return {
    order_id: row.order_id,
    status: row.status,
    order_type: row.order_type,
    total_amount: row.total_amount,
    amount_paid: row.amount_paid,
    branch_name: row.branch_name || null,
    created_at: row.created_at,
    items: Array.isArray(row.items)
      ? row.items.map((item) => ({
        name: item.product_name || item.name,
        quantity: item.quantity,
      }))
      : undefined,
  };
}

module.exports = {
  fail, ok, denied, publicService, publicBranch, publicHold,
  publicProduct, publicProductReservation, publicOrder,
};
