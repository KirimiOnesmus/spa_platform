'use strict';

const holdPayment = require('../../payments/holdPayment.service');
const holdRepo = require('../../../repositories/bookingHold.repository');
const customerRepo = require('../../../repositories/customer.repository');
const { generateActionToken } = require('../../../utils/actionToken');
const { normalizePhone } = require('../../../utils/phone');
const env = require('../../../config/env');
const aiConfig = require('../../../config/ai');
const { PAYMENT_STATUS, TOKEN_ACTION } = require('../../../config/constants');
const { fail, ok } = require('./result');
const { paymentIsConfirmed } = require('../../../utils/aiGuardrails');

function holdArgs(ctx, args = {}) {
  return args.holdId || args.hold_id || ctx.holdId;
}

async function resolveCustomerId(ctx, hold, args = {}) {
  if (ctx.tenantCustomerId) return ctx.tenantCustomerId;
  if (hold?.tenant_customer_id) return hold.tenant_customer_id;
  const phone = normalizePhone(args.phone || args.payer_phone || args.customerPhone || ctx.channelIdentifier);
  if (!phone) return null;
  const identity = await customerRepo.findOrCreateGlobalIdentity({
    name: args.customerName || ctx.displayName || 'Customer',
    phone,
  });
  const tc = await customerRepo.findOrCreateTenantCustomer({
    tenantId: ctx.tenantId,
    customerId: identity.customer_id,
  });
  if (tc.status === 'blocked') return null;
  if (hold?.hold_id) {
    await holdRepo.attachCustomer(hold.hold_id, ctx.tenantId, tc.tenant_customer_id);
  }
  return tc.tenant_customer_id;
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

async function generate_checkout_link(ctx, args = {}) {
  const holdId = holdArgs(ctx, args);
  if (!holdId) return fail('holdId is required');
  const hold = await holdRepo.findById(holdId, ctx.tenantId);
  if (!hold) return fail('HOLD_NOT_FOUND');
  if (String(hold.status).toLowerCase() !== 'active') return fail('HOLD_NOT_ACTIVE');

  const customerId = await resolveCustomerId(ctx, hold, args);
  if (!customerId) return fail('CUSTOMER_REQUIRED');

  const rawToken = await generateActionToken({
    tenantId: ctx.tenantId,
    tenantCustomerId: customerId,
    actionType: TOKEN_ACTION.CHECKOUT,
    referenceType: 'booking_hold',
    referenceId: holdId,
    expiresMinutes: aiConfig.checkoutLinkExpiryMinutes,
  });
  const portal = env.app.portalBaseUrl;
  const checkoutUrl = portal ? `${portal}/pay/${rawToken}` : `/pay/${rawToken}`;
  return ok({
    hold_id: holdId,
    checkout_url: checkoutUrl,
    expires_minutes: aiConfig.checkoutLinkExpiryMinutes,
    confirmed: false,
    note: 'Payment happens on the checkout page. Chat never starts a payment prompt.',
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

const get_payment_status = check_payment_status;

module.exports = {
  calculate_deposit,
  generate_checkout_link,
  check_payment_status,
  get_payment_status,
};
