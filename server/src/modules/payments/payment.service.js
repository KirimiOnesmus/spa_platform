'use strict';

const paymentRepo  = require('../../repositories/payment.repository');
const appointmentRepo = require('../../repositories/appointment.repository');
const orderRepo = require('../../repositories/order.repository');
const notifyEvents = require('../../utils/notifyEvents');
const { hasBranchAccess, resolveScopedBranchIds } = require('../../utils/branchAccess');
const db = require('../../config/database');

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
  const { status, paymentMethod, branchId, page, limit } = ctxQuery;
  const branchIds = resolveScopedBranchIds(branchId, ctxUserBranches);
  const { rows, total } = await paymentRepo.findByTenant(ctxTenantId, { status, paymentMethod, branchIds, page, limit });
  return { success: true, data: rows, meta: { total, page, limit } };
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

  if (paymentMethod === 'cash') {
    await paymentRepo.confirmPayment(paymentId, ctxTenantId, {
      gatewayRef: 'cash',
      confirmedBy: ctxUserId,
    });
    if (referenceType === 'appointment' && (paymentPurpose === 'deposit' || paymentPurpose === 'full')) {
      await appointmentRepo.update(referenceId, ctxTenantId, { deposit_paid: 1 });
    }
  }

  return {
    success: true,
    data: { paymentId, status: paymentMethod === 'cash' ? 'confirmed' : 'pending' },
    audit: { action: 'payment.recorded', targetType: 'payment', targetId: paymentId, changes: { paymentMethod, amount, referenceType } },
  };
}

async function confirmPayment(ctx) {
  const { ctxTenantId, ctxUserId, ctxParams, ctxBody } = ctx;
  const { paymentId } = ctxParams;

  await paymentRepo.confirmPayment(paymentId, ctxTenantId, {
    gatewayRef:      ctxBody.gatewayRef,
    gatewayResponse: ctxBody.gatewayResponse,
    confirmedBy:     ctxUserId,
  });

  const audit = { action: 'payment.confirmed', targetType: 'payment', targetId: paymentId, changes: { gatewayRef: ctxBody.gatewayRef } };

  db.queryOne('SELECT * FROM payments WHERE payment_id = ?', [paymentId]).then((p) => {
    if (p && p.tenant_customer_id) {
      notifyEvents.onPaymentReceived({
        paymentId,
        tenantCustomerId: p.tenant_customer_id,
        amount:          p.amount,
        paymentMethod:   p.payment_method,
        paymentPurpose:  p.payment_purpose,
        gatewayRef:      p.gateway_ref,
      }, ctxTenantId).catch(() => {});
    }
  }).catch(() => {});

  return { success: true, data: { paymentId, status: 'confirmed' }, audit };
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
  getPaymentsByReference,
};
