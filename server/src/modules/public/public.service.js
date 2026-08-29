'use strict';

const { validateActionToken }  = require('../../utils/actionToken');
const appointmentRepo = require('../../repositories/appointment.repository');
const orderRepo       = require('../../repositories/order.repository');
const db              = require('../../config/database');
const { generateId }  = require('../../utils/crypto');
const { enqueueWrite } = require('../../utils/dualWrite');

function hasBranchAccess(branchId, userBranches) {
  return userBranches === null || userBranches.includes(branchId);
}

async function getBookingByToken(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const tokenRecord = await validateActionToken(ctxParams.token, 'booking_view');
  if (!tokenRecord) return { success: false, reason: 'PUBLIC_GETBOOKINGBYTOKEN_UNAUTHORIZED_1' };

  const appointment = await appointmentRepo.findById(tokenRecord.reference_id);
  if (!appointment) return { success: false, reason: 'PUBLIC_GETBOOKINGBYTOKEN_NOTFOUND_2' };


  return { success: true, data: {
    appointmentId:  appointment.appointment_id,
    serviceName:    appointment.service_name,
    branchName:     appointment.branch_name,
    staffName:      appointment.staff_name,
    scheduledDate:  appointment.scheduled_date,
    scheduledTime:  appointment.scheduled_time,
    durationMinutes: appointment.duration_minutes,
    status:         appointment.status,
    price:          appointment.price,
    depositAmount:  appointment.deposit_amount,
    depositPaid:    !!appointment.deposit_paid,
    notes:          appointment.notes,
  } };
}

async function getOrderByToken(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const tokenRecord = await validateActionToken(ctxParams.token, 'order_view');
  if (!tokenRecord) return { success: false, reason: 'PUBLIC_GETORDERBYTOKEN_UNAUTHORIZED_1' };

  const order = await orderRepo.findById(tokenRecord.reference_id, tokenRecord.tenant_id);
  if (!order) return { success: false, reason: 'PUBLIC_GETORDERBYTOKEN_NOTFOUND_2' };

  return { success: true, data: {
    orderId:        order.order_id,
    status:         order.status,
    orderType:      order.order_type,
    totalAmount:    order.total_amount,
    amountPaid:     order.amount_paid,
    branchName:     order.branch_name,
    deliveryAddress: order.delivery_address,
    createdAt:      order.created_at,
    items: order.items?.map(i => ({
      productName: i.product_name,
      quantity:    i.quantity,
      unitPrice:   i.unit_price,
      totalPrice:  i.total_price,
    })),
  } };
}

async function submitRating(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { score, comment } = ctxBody;

  let tokenRecord = await validateActionToken(ctxParams.token, 'service_rating');
  let ratingType  = 'service';

  if (!tokenRecord) {
    tokenRecord = await validateActionToken(ctxParams.token, 'product_rating');
    ratingType  = 'product';
  }

  if (!tokenRecord) return { success: false, reason: 'PUBLIC_SUBMITRATING_UNAUTHORIZED_1' };

  const existing = await db.queryOne(
    `SELECT rating_id FROM ratings
      WHERE tenant_customer_id = ? AND rating_type = ? AND reference_id = ?`,
    [tokenRecord.tenant_customer_id, ratingType, tokenRecord.reference_id],
  );

  if (existing) return { success: false, reason: 'PUBLIC_SUBMITRATING_CONFLICT_2' };

  const ratingId = generateId();
  await db.query(
    `INSERT INTO ratings
       (rating_id, tenant_id, tenant_customer_id, rating_type, reference_id, score, comment, is_verified, token_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    [ratingId, tokenRecord.tenant_id, tokenRecord.tenant_customer_id,
     ratingType, tokenRecord.reference_id, score, comment ?? null, tokenRecord.token_id],
  );

  enqueueWrite({ collection: 'ratings', operation: 'INSERT',
    payload: { rating_id: ratingId, tenant_id: tokenRecord.tenant_id, rating_type: ratingType, score },
    primaryKey: ratingId, tenantId: tokenRecord.tenant_id });

  return { success: true, data: { ratingId, message: 'Thank you for your feedback!' } };
}

module.exports = {
  getBookingByToken,
  getOrderByToken,
  submitRating,
};
