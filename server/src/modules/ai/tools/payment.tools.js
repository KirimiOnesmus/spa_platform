'use strict';

const holdPayment = require('../../payments/holdPayment.service');
const { PAYMENT_STATUS } = require('../../../config/constants');
const { fail, ok } = require('./result');
const { paymentIsConfirmed } = require('../../../utils/aiGuardrails');

function holdArgs(ctx, args = {}) {
  return args.holdId || args.hold_id || ctx.holdId;
}

async function calculate_deposit(ctx, args = {}) {
  const holdId = holdArgs(ctx, args);
  if (!holdId) return fail('holdId is required');
  const result = await holdPayment.quoteHold({
    ctxTenantId: ctx.tenantId,
    ctxUserBranches: null,
    ctxParams: { holdId },
  });
  if (!result.success) return fail(result.reason || 'Could not calculate deposit');
  return ok({
    hold_id: result.data.holdId,
    amount: result.data.amount,
    purpose: result.data.purpose,
    full_price: result.data.fullPrice,
    expires_at: result.data.expiresAt,
    hold_status: result.data.status,
    confirmed: false,
  });
}

async function create_payment_request(ctx, args = {}) {
  const holdId = holdArgs(ctx, args);
  const phone = args.phone || args.payer_phone || args.customerPhone;
  if (!holdId) return fail('holdId is required');
  if (!phone) return fail('payer phone is required');
  const result = await holdPayment.startHoldStk({
    ctxTenantId: ctx.tenantId,
    ctxUserBranches: null,
    ctxParams: { holdId },
    ctxBody: {
      phone,
      customerName: args.customerName || ctx.displayName,
    },
  });
  if (!result.success) return fail(result.reason || 'Could not start payment');
  return ok({
    hold_id: result.data.holdId,
    payment_id: result.data.paymentId,
    status: result.data.status || 'pending',
    amount: result.data.amount,
    purpose: result.data.purpose,
    expires_at: result.data.expiresAt,
    reused: Boolean(result.data.reused),
    confirmed: false,
    note: 'An M-Pesa prompt was requested. Payment is not confirmed until the webhook verifies it.',
  });
}

async function check_payment_status(ctx, args = {}) {
  const holdId = holdArgs(ctx, args);
  if (!holdId) return fail('holdId is required');
  const result = await holdPayment.getHoldPayment({
    ctxTenantId: ctx.tenantId,
    ctxUserBranches: null,
    ctxParams: { holdId },
  });
  if (!result.success) return fail(result.reason || 'Could not read payment status');
  const hold = result.data.hold;
  const payment = result.data.payment;
  const attempt = result.data.attempt;
  const confirmed = paymentIsConfirmed(payment) || payment?.status === PAYMENT_STATUS.CONFIRMED;
  return ok({
    hold_id: hold.hold_id,
    hold_status: hold.status,
    hold_live: Boolean(result.data.live),
    appointment_id: hold.appointment_id || null,
    payment_id: payment?.payment_id || null,
    payment_status: payment?.status || 'none',
    attempt_status: attempt?.status || null,
    amount: payment?.amount || null,
    confirmed,
    verified: Boolean(confirmed && hold.appointment_id),
  });
}

module.exports = { calculate_deposit, create_payment_request, check_payment_status };
