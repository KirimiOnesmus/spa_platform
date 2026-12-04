'use strict';

const paymentRepo  = require('../../repositories/payment.repository');
const appointmentRepo = require('../../repositories/appointment.repository');
const orderRepo = require('../../repositories/order.repository');
const notifyEvents = require('../../utils/notifyEvents');
const { hasBranchAccess, resolveScopedBranchIds } = require('../../utils/branchAccess');

async function listAccounts(ctx) {
  const { ctxTenantId } = ctx;
  const accounts = await paymentRepo.findAccountsByTenant(ctxTenantId);
  return { success: true, data: accounts };
}

async function createAccount(ctx) {
  const { ctxTenantId, ctxUserId, ctxBody } = ctx;
  const { provider, accountName, credentials } = ctxBody;

  const accountId = await paymentRepo.createAccount({
    tenantId:    ctxTenantId,
    provider,
    accountName,
    credentials,
    createdBy:   ctxUserId,
    verificationStatus: 'unverified',
  });

  const audit = { action: 'payment.account_created', targetType: 'payment_account', targetId: accountId, changes: { provider, accountName } };

  return { success: true, data: { accountId }, audit };
}

async function listPayments(ctx) {
  const { ctxTenantId, ctxUserBranches, ctxQuery } = ctx;
  const { status, paymentMethod, branchId, search, page, limit } = ctxQuery;
  const branchIds = resolveScopedBranchIds(branchId, ctxUserBranches);
  const { rows, total, summary } = await paymentRepo.findByTenant(ctxTenantId, { status, paymentMethod, branchIds, search, page, limit });
  return { success: true, data: rows, meta: { total, page, limit, summary } };
}

async function createPayment(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxBody } = ctx;
  const { accountId, referenceType, referenceId, amount, paymentMethod, paymentPurpose, branchId } = ctxBody;

  let resolvedBranchId = branchId ?? null;
  let tenantCustomerId = null;

  if (referenceType === 'appointment') {
    const appt = await appointmentRepo.findById(referenceId);
    if (!appt || appt.tenant_id !== ctxTenantId) return { success: false, reason: 'PAYMENT_REF_NOT_FOUND' };
    if (!hasBranchAccess(appt.branch_id, ctxUserBranches)) return { success: false, reason: 'PAYMENT_BRANCH_FORBIDDEN' };
    resolvedBranchId = appt.branch_id;
    tenantCustomerId = appt.tenant_customer_id;
  } else if (referenceType === 'order') {
    const order = await orderRepo.findById(referenceId, ctxTenantId);
    if (!order) return { success: false, reason: 'PAYMENT_REF_NOT_FOUND' };
    if (!hasBranchAccess(order.branch_id, ctxUserBranches)) return { success: false, reason: 'PAYMENT_BRANCH_FORBIDDEN' };
    resolvedBranchId = order.branch_id;
    tenantCustomerId = order.tenant_customer_id;
  }

  if (resolvedBranchId && !hasBranchAccess(resolvedBranchId, ctxUserBranches)) {
    return { success: false, reason: 'PAYMENT_BRANCH_FORBIDDEN' };
  }
  if (paymentMethod !== 'cash' && !accountId) {
    return { success: false, reason: 'PAYMENT_ACCOUNT_REQUIRED' };
  }

  const paymentId = await paymentRepo.createPayment({
    tenantId: ctxTenantId,
    branchId: resolvedBranchId,
    accountId: accountId ?? null,
    referenceType,
    referenceId,
    tenantCustomerId,
    amount,
    paymentMethod,
    paymentPurpose,
  });

  let confirmedPayment = null;
  if (paymentMethod === 'cash') {
    confirmedPayment = await paymentRepo.confirmPayment(paymentId, ctxTenantId, {
      gatewayRef: 'cash',
      confirmedBy: ctxUserId,
    });
    if (!confirmedPayment) return { success: false, reason: 'PAYMENT_NOT_CONFIRMABLE' };
    if (referenceType === 'appointment' && (paymentPurpose === 'deposit' || paymentPurpose === 'full')) {
      await appointmentRepo.update(referenceId, ctxTenantId, { deposit_paid: 1 });
    }
    if (tenantCustomerId) {
      notifyEvents.onPaymentReceived({
        paymentId,
        tenantCustomerId,
        amount: confirmedPayment.amount,
        paymentMethod: confirmedPayment.payment_method,
        paymentPurpose: confirmedPayment.payment_purpose,
        gatewayRef: confirmedPayment.gateway_ref,
        receiptNumber: confirmedPayment.receipt_number,
      }, ctxTenantId).catch(() => {});
    }
  }

  return {
    success: true,
    data: {
      paymentId,
      status: paymentMethod === 'cash' ? 'confirmed' : 'pending',
      receipt: confirmedPayment ? {
        receiptNumber: confirmedPayment.receipt_number,
        issuedAt: confirmedPayment.receipt_issued_at,
      } : null,
    },
    audit: { action: 'payment.recorded', targetType: 'payment', targetId: paymentId, changes: { paymentMethod, amount, referenceType } },
  };
}

async function confirmPayment(ctx) {
  const { ctxTenantId, ctxUserId, ctxParams, ctxBody } = ctx;
  const { paymentId } = ctxParams;

  const existing = await paymentRepo.findById(paymentId, ctxTenantId);
  if (!existing) return { success: false, reason: 'PAYMENT_NOT_FOUND' };
  if (!hasBranchAccess(existing.branch_id, ctx.ctxUserBranches)) {
    return { success: false, reason: 'PAYMENT_BRANCH_FORBIDDEN' };
  }

  const confirmed = await paymentRepo.confirmPayment(paymentId, ctxTenantId, {
    gatewayRef:      ctxBody.gatewayRef,
    gatewayResponse: ctxBody.gatewayResponse,
    confirmedBy:     ctxUserId,
  });
  if (!confirmed) return { success: false, reason: 'PAYMENT_NOT_CONFIRMABLE' };

  const audit = { action: 'payment.confirmed', targetType: 'payment', targetId: paymentId, changes: { gatewayRef: ctxBody.gatewayRef } };

  if (confirmed.tenant_customer_id) {
      notifyEvents.onPaymentReceived({
        paymentId,
        tenantCustomerId: confirmed.tenant_customer_id,
        amount:          confirmed.amount,
        paymentMethod:   confirmed.payment_method,
        paymentPurpose:  confirmed.payment_purpose,
        gatewayRef:      confirmed.gateway_ref,
        receiptNumber:   confirmed.receipt_number,
      }, ctxTenantId).catch(() => {});
  }

  return {
    success: true,
    data: {
      paymentId,
      status: 'confirmed',
      receipt: { receiptNumber: confirmed.receipt_number, issuedAt: confirmed.receipt_issued_at },
    },
    audit,
  };
}

async function getReceipt(ctx) {
  const { ctxTenantId, ctxParams, ctxUserBranches } = ctx;
  const payment = await paymentRepo.findById(ctxParams.paymentId, ctxTenantId);
  if (!payment) return { success: false, reason: 'PAYMENT_NOT_FOUND' };
  if (!hasBranchAccess(payment.branch_id, ctxUserBranches)) {
    return { success: false, reason: 'PAYMENT_BRANCH_FORBIDDEN' };
  }
  const receipt = await paymentRepo.getReceipt(ctxParams.paymentId, ctxTenantId);
  if (!receipt) return { success: false, reason: 'PAYMENT_RECEIPT_NOT_READY' };
  return { success: true, data: receipt };
}

async function getPaymentsByReference(ctx) {
  const { ctxTenantId, ctxParams } = ctx;
  const { referenceType, referenceId } = ctxParams;
  const payments = await paymentRepo.findByReference(referenceType, referenceId, ctxTenantId);
  return { success: true, data: payments };
}

module.exports = {
  listAccounts,
  createAccount,
  listPayments,
  createPayment,
  confirmPayment,
  getReceipt,
  getPaymentsByReference,
};
