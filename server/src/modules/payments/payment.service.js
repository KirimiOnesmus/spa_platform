'use strict';

const paymentRepo  = require('../../repositories/payment.repository');
const appointmentRepo = require('../../repositories/appointment.repository');
const notifyEvents = require('../../utils/notifyEvents');

function hasBranchAccess(branchId, userBranches) {
  return userBranches === null || userBranches.includes(branchId);
}

async function listAccounts(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const accounts = await paymentRepo.findAccountsByTenant(ctxTenantId);
  return { success: true, data: accounts };
}

async function createAccount(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { provider, accountName, credentials } = ctxBody;

  const accountId = await paymentRepo.createAccount({
    tenantId:    ctxTenantId,
    provider,
    accountName,
    credentials,
    createdBy:   ctxUserId,
  });

  const audit = { action: 'payment.account_created', targetType: 'payment_account', targetId: accountId, changes: { provider, accountName } };

  return { success: true, data: { accountId }, audit };
}

async function listPayments(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { status, paymentMethod, branchId, page, limit } = ctxQuery;
  const { rows, total } = await paymentRepo.findByTenant(ctxTenantId, { status, paymentMethod, branchId, page, limit });
  return { success: true, data: rows, meta: { total, page, limit } };
}

async function createPayment(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { accountId, referenceType, referenceId, amount, paymentMethod, paymentPurpose, branchId } = ctxBody;

  const paymentId = await paymentRepo.createPayment({
    ctxTenantId, branchId, accountId, referenceType, referenceId, amount, paymentMethod, paymentPurpose,
  });

  return { success: true, data: { paymentId } };
}

async function confirmPayment(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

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
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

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
