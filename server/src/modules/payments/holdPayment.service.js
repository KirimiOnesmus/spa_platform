'use strict';

const db = require('../../config/database');
const holdRepo = require('../../repositories/bookingHold.repository');
const paymentRepo = require('../../repositories/payment.repository');
const exceptionRepo = require('../../repositories/paymentException.repository');
const appointmentRepo = require('../../repositories/appointment.repository');
const customerRepo = require('../../repositories/customer.repository');
const serviceRepo = require('../../repositories/service.repository');
const { createPaymentIntent } = require('./payment-provider.service');
const { evaluateSlot, normalizeTime } = require('../../utils/availabilityEngine');
const { resolvePrice } = require('../../utils/pricingEngine');
const { decideHoldPaymentOutcome } = require('../../utils/holdPaymentMath');
const { hasBranchAccess } = require('../../utils/branchAccess');
const notifyEvents = require('../../utils/notifyEvents');
const logger = require('../../utils/logger');
const {
  AUDIT_ACTION,
  BOOKING_HOLD_STATUS,
  PAYMENT_REFERENCE_TYPE,
  PAYMENT_PURPOSE,
  PAYMENT_EXCEPTION_STATUS,
  APPOINTMENT_SOURCE,
} = require('../../config/constants');

async function resolveDeposit({ tenantId, hold }) {
  const branchServices = await serviceRepo.findByBranch(hold.branch_id, tenantId);
  const branchService = branchServices.find((row) => row.service_id === hold.service_id);
  const date = hold.scheduled_date instanceof Date
    ? hold.scheduled_date.toISOString().slice(0, 10)
    : String(hold.scheduled_date).slice(0, 10);
  const priceResult = await resolvePrice({
    tenantId,
    ctxTenantId: tenantId,
    serviceId: hold.service_id,
    branchId: hold.branch_id,
    date,
    time: normalizeTime(hold.scheduled_time),
  });
  const fullPrice = Number(priceResult.effectivePrice || 0);
  const depositRequired = Boolean(branchService?.deposit_required);
  const configuredDeposit = Number(branchService?.deposit_amount || 0);
  if (depositRequired && configuredDeposit > 0) {
    return { amount: configuredDeposit, purpose: PAYMENT_PURPOSE.DEPOSIT, fullPrice };
  }
  return { amount: fullPrice, purpose: PAYMENT_PURPOSE.FULL, fullPrice };
}

async function ensureCustomer({ tenantId, hold, phone, customerName }) {
  if (hold.tenant_customer_id) return hold.tenant_customer_id;
  const identity = await customerRepo.findOrCreateGlobalIdentity({
    name: customerName || hold.staff_name || 'Customer',
    phone,
  });
  const tc = await customerRepo.findOrCreateTenantCustomer({
    tenantId,
    customerId: identity.customer_id,
  });
  if (tc.status === 'blocked') return { blocked: true };
  await holdRepo.attachCustomer(hold.hold_id, tenantId, tc.tenant_customer_id);
  return tc.tenant_customer_id;
}

async function startHoldStk(ctx) {
  const { ctxTenantId, ctxUserBranches, ctxParams, ctxBody } = ctx;
  await holdRepo.expireDue();
  const hold = await holdRepo.findLiveById(ctxParams.holdId, ctxTenantId);
  if (!hold) {
    const existing = await holdRepo.findById(ctxParams.holdId, ctxTenantId);
    if (!existing) return { success: false, reason: 'HOLD_NOT_FOUND' };
    return { success: false, reason: 'HOLD_NOT_ACTIVE' };
  }
  if (!hasBranchAccess(hold.branch_id, ctxUserBranches)) return { success: false, reason: 'BRANCH_FORBIDDEN' };

  const phone = ctxBody.phone;
  if (!phone) return { success: false, reason: 'PAYER_PHONE_REQUIRED' };

  const customerId = await ensureCustomer({
    tenantId: ctxTenantId,
    hold,
    phone,
    customerName: ctxBody.customerName,
  });
  if (customerId?.blocked) return { success: false, reason: 'CUSTOMER_BLOCKED' };

  const pending = await paymentRepo.findPendingByReference(
    PAYMENT_REFERENCE_TYPE.BOOKING_HOLD,
    hold.hold_id,
    ctxTenantId,
  );
  if (pending) {
    const attempt = await paymentRepo.findLatestAttempt(pending.payment_id, ctxTenantId);
    if (attempt?.status === 'pending') {
      return {
        success: true,
        data: {
          holdId: hold.hold_id,
          paymentId: pending.payment_id,
          attemptId: attempt.attempt_id,
          status: 'pending',
          reused: true,
          expiresAt: hold.expires_at,
          amount: pending.amount,
        },
      };
    }
  }

  const quote = await resolveDeposit({ tenantId: ctxTenantId, hold });
  const amount = ctxBody.amount != null ? Number(ctxBody.amount) : quote.amount;
  if (!Number.isFinite(amount) || amount <= 0) return { success: false, reason: 'PAYMENT_AMOUNT_INVALID' };

  let intent;
  try {
    intent = await createPaymentIntent({
      tenantId: ctxTenantId,
      branchId: hold.branch_id,
      referenceType: PAYMENT_REFERENCE_TYPE.BOOKING_HOLD,
      referenceId: hold.hold_id,
      tenantCustomerId: typeof customerId === 'string' ? customerId : hold.tenant_customer_id,
      amount,
      paymentPurpose: quote.purpose,
      phone,
      accountReference: hold.hold_id,
      transactionDesc: 'Booking deposit',
      payerPhone: phone,
    });
  } catch (err) {
    logger.warn({ holdId: hold.hold_id, detail: err.message }, 'Hold STK request failed');
    return { success: false, reason: 'MPESA_STK_FAILED', detail: err.message };
  }
  if (!intent.success) return intent;

  await holdRepo.setStatus(hold.hold_id, ctxTenantId, {
    status: BOOKING_HOLD_STATUS.ACTIVE,
    paymentId: intent.paymentId,
  });

  return {
    success: true,
    data: {
      holdId: hold.hold_id,
      paymentId: intent.paymentId,
      attemptId: intent.attemptId,
      status: intent.status,
      provider: intent.provider,
      providerReference: intent.providerReference,
      amount,
      purpose: quote.purpose,
      expiresAt: hold.expires_at,
    },
    audit: {
      action: AUDIT_ACTION.PAYMENT_STK_REQUESTED,
      targetType: 'payment',
      targetId: intent.paymentId,
      changes: { holdId: hold.hold_id, amount, purpose: quote.purpose },
    },
  };
}

async function getHoldPayment(ctx) {
  const { ctxTenantId, ctxUserBranches, ctxParams } = ctx;
  await holdRepo.expireDue();
  const hold = await holdRepo.findById(ctxParams.holdId, ctxTenantId);
  if (!hold) return { success: false, reason: 'HOLD_NOT_FOUND' };
  if (!hasBranchAccess(hold.branch_id, ctxUserBranches)) return { success: false, reason: 'BRANCH_FORBIDDEN' };
  const live = await holdRepo.findLiveById(ctxParams.holdId, ctxTenantId);

  const payments = await paymentRepo.findByReference(
    PAYMENT_REFERENCE_TYPE.BOOKING_HOLD,
    hold.hold_id,
    ctxTenantId,
  );
  const latest = payments[0] || null;
  const attempt = latest
    ? await paymentRepo.findLatestAttempt(latest.payment_id, ctxTenantId)
    : null;

  return {
    success: true,
    data: {
      hold,
      live: Boolean(live),
      payment: latest,
      attempt: attempt
        ? {
            attemptId: attempt.attempt_id,
            status: attempt.status,
            resultCode: attempt.result_code,
            resultDescription: attempt.result_description,
            createdAt: attempt.created_at,
          }
        : null,
    },
  };
}

async function confirmHoldAppointment({ tenantId, hold, payment, conn }) {
  const date = hold.scheduled_date instanceof Date
    ? hold.scheduled_date.toISOString().slice(0, 10)
    : String(hold.scheduled_date).slice(0, 10);
  const time = normalizeTime(hold.scheduled_time);
  const branchServices = await serviceRepo.findByBranch(hold.branch_id, tenantId, conn);
  const branchService = (branchServices || []).find((row) => row.service_id === hold.service_id);
  const priceResult = await resolvePrice({
    tenantId,
    ctxTenantId: tenantId,
    serviceId: hold.service_id,
    branchId: hold.branch_id,
    date,
    time,
  });
  const depositAmount = branchService?.deposit_required ? (branchService.deposit_amount ?? payment.amount) : payment.amount;

  const appointmentId = await appointmentRepo.create({
    tenantId,
    branchId: hold.branch_id,
    tenantCustomerId: hold.tenant_customer_id || payment.tenant_customer_id,
    serviceId: hold.service_id,
    staffId: hold.staff_id,
    scheduledDate: date,
    scheduledTime: time,
    durationMinutes: hold.duration_minutes,
    price: priceResult.effectivePrice,
    depositAmount,
    notes: null,
    bookingSource: APPOINTMENT_SOURCE.ONLINE,
    createdBy: hold.created_by,
    bookingHoldId: hold.hold_id,
    status: 'confirmed',
    depositPaid: 1,
  }, conn);

  await holdRepo.setStatus(hold.hold_id, tenantId, {
    status: BOOKING_HOLD_STATUS.CONVERTED,
    appointmentId,
    paymentId: payment.payment_id,
  }, conn);

  return appointmentId;
}

async function onHoldPaymentSettled({ paymentId, tenantId }) {
  const payment = await paymentRepo.findById(paymentId, tenantId);
  if (!payment || payment.reference_type !== PAYMENT_REFERENCE_TYPE.BOOKING_HOLD) {
    if (payment?.reference_type === PAYMENT_REFERENCE_TYPE.APPOINTMENT && payment.status === 'confirmed') {
      await appointmentRepo.update(payment.reference_id, tenantId, { deposit_paid: 1 });
      notifyEvents.onPaymentReceived({
        paymentId,
        tenantCustomerId: payment.tenant_customer_id,
        amount: payment.amount,
        paymentMethod: payment.payment_method,
        paymentPurpose: payment.payment_purpose,
        gatewayRef: payment.gateway_ref,
        receiptNumber: payment.receipt_number,
      }, tenantId).catch(() => {});
    }
    return { ok: true, skipped: true };
  }

  const result = await db.withTransaction(async (conn) => {
    const hold = await holdRepo.findByPaymentId(paymentId, tenantId, conn);
    if (!hold) return { action: 'ignore', reason: 'HOLD_MISSING' };

    let slotOk = false;
    if (hold.status === BOOKING_HOLD_STATUS.EXPIRED || hold.status === BOOKING_HOLD_STATUS.RELEASED) {
      const slot = await evaluateSlot({
        tenantId,
        branchId: hold.branch_id,
        serviceId: hold.service_id,
        staffId: hold.staff_id,
        date: hold.scheduled_date,
        time: hold.scheduled_time,
        durationMinutes: hold.duration_minutes,
        bookingSource: APPOINTMENT_SOURCE.ONLINE,
        excludeHoldId: hold.hold_id,
        lock: true,
        conn,
      });
      slotOk = Boolean(slot.ok);
    }

    const decision = decideHoldPaymentOutcome({ hold, slotOk });
    if (decision.action === 'noop' || decision.action === 'ignore') {
      return { ...decision, appointmentId: hold.appointment_id || null };
    }

    if (decision.action === 'confirm') {
      const appointmentId = hold.appointment_id
        || await confirmHoldAppointment({ tenantId, hold, payment, conn });
      return { action: 'confirm', appointmentId, reason: decision.reason };
    }

    const exceptionId = await exceptionRepo.create({
      tenantId,
      paymentId,
      holdId: hold.hold_id,
      reason: decision.reason,
      notes: 'Payment succeeded after the slot was no longer available. Do not double-book.',
    }, conn);
    return { action: 'exception', exceptionId, reason: decision.reason };
  });

  if (result.action === 'confirm' && result.appointmentId) {
    appointmentRepo.findById(result.appointmentId).then((created) => {
      if (!created) return;
      notifyEvents.onAppointmentBooked({
        appointmentId: result.appointmentId,
        tenantCustomerId: created.tenant_customer_id,
        serviceName: created.service_name,
        branchName: created.branch_name,
        staffName: created.staff_name,
        scheduledDate: created.scheduled_date,
        scheduledTime: created.scheduled_time,
        price: created.price,
      }, tenantId).catch(() => {});
      notifyEvents.onAppointmentConfirmed({
        appointmentId: result.appointmentId,
        tenantCustomerId: created.tenant_customer_id,
        serviceName: created.service_name,
        branchName: created.branch_name,
        scheduledDate: created.scheduled_date,
        scheduledTime: created.scheduled_time,
      }, tenantId).catch(() => {});
      notifyEvents.onPaymentReceived({
        paymentId,
        tenantCustomerId: created.tenant_customer_id,
        amount: payment.amount,
        paymentMethod: payment.payment_method,
        paymentPurpose: payment.payment_purpose,
        gatewayRef: payment.gateway_ref,
        receiptNumber: payment.receipt_number,
      }, tenantId).catch(() => {});
    }).catch(() => {});
  }

  return { ok: true, ...result };
}

async function listExceptions(ctx) {
  const { rows, total } = await exceptionRepo.findByTenant(ctx.ctxTenantId, ctx.ctxQuery || {});
  const { page = 1, limit = 9 } = ctx.ctxQuery || {};
  return { success: true, data: rows, meta: { total, page, limit } };
}

async function resolveException(ctx) {
  const { ctxTenantId, ctxUserId, ctxParams, ctxBody } = ctx;
  const row = await exceptionRepo.findById(ctxParams.exceptionId, ctxTenantId);
  if (!row) return { success: false, reason: 'EXCEPTION_NOT_FOUND' };
  if (row.status !== PAYMENT_EXCEPTION_STATUS.OPEN) {
    return { success: false, reason: 'EXCEPTION_NOT_OPEN' };
  }
  const status = ctxBody.status || PAYMENT_EXCEPTION_STATUS.RESOLVED;
  await exceptionRepo.resolve(ctxParams.exceptionId, ctxTenantId, {
    status,
    notes: ctxBody.notes,
    resolvedBy: ctxUserId,
  });
  return {
    success: true,
    data: { exceptionId: ctxParams.exceptionId, status },
    audit: {
      action: AUDIT_ACTION.PAYMENT_EXCEPTION_RESOLVED,
      targetType: 'payment_exception',
      targetId: ctxParams.exceptionId,
      changes: { status, notes: ctxBody.notes || null },
    },
  };
}

async function getPayment(ctx) {
  const { ctxTenantId, ctxParams } = ctx;
  const payment = await paymentRepo.findById(ctxParams.paymentId, ctxTenantId);
  if (!payment) return { success: false, reason: 'PAYMENT_NOT_FOUND' };
  const attempt = await paymentRepo.findLatestAttempt(payment.payment_id, ctxTenantId);
  return { success: true, data: { ...payment, attempt } };
}

async function quoteHold(ctx) {
  const { ctxTenantId, ctxUserBranches, ctxParams } = ctx;
  await holdRepo.expireDue();
  const hold = await holdRepo.findLiveById(ctxParams.holdId, ctxTenantId);
  if (!hold) {
    const existing = await holdRepo.findById(ctxParams.holdId, ctxTenantId);
    if (!existing) return { success: false, reason: 'HOLD_NOT_FOUND' };
    return { success: false, reason: 'HOLD_NOT_ACTIVE' };
  }
  if (!hasBranchAccess(hold.branch_id, ctxUserBranches)) return { success: false, reason: 'BRANCH_FORBIDDEN' };
  const quote = await resolveDeposit({ tenantId: ctxTenantId, hold });
  return {
    success: true,
    data: {
      holdId: hold.hold_id,
      status: hold.status,
      expiresAt: hold.expires_at,
      amount: quote.amount,
      purpose: quote.purpose,
      fullPrice: quote.fullPrice,
      confirmed: false,
    },
  };
}

module.exports = {
  startHoldStk,
  getHoldPayment,
  onHoldPaymentSettled,
  listExceptions,
  resolveException,
  getPayment,
  quoteHold,
};
