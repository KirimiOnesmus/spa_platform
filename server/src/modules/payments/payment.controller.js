'use strict';

const paymentService = require('./payment.service');
const holdPayment = require('./holdPayment.service');
const { auditLog } = require('../../middleware/auditLogger');
const response = require('../../utils/response');

const FAILURE = {
  PAYMENT_REF_NOT_FOUND: (r) => response.notFound(r.res, 'Appointment or order not found'),
  PAYMENT_BRANCH_FORBIDDEN: (r) => response.forbidden(r.res, 'You can only record payments for your branches'),
  PAYMENT_ACCOUNT_REQUIRED: (r) => response.badRequest(r.res, 'A payment account is required for this method'),
  PAYMENT_NOT_FOUND: (r) => response.notFound(r.res, 'Payment not found'),
  PAYMENT_NOT_CONFIRMABLE: (r) => response.conflict(r.res, 'This payment cannot be confirmed in its current status'),
  PAYMENT_RECEIPT_NOT_READY: (r) => response.conflict(r.res, 'A receipt is available after payment confirmation'),
  EXCEPTION_NOT_FOUND: (r) => response.notFound(r.res, 'Payment exception not found'),
  EXCEPTION_NOT_OPEN: (r) => response.badRequest(r.res, 'This exception is already closed'),
};

function sendFailure(res, result) {
  const handler = FAILURE[result.reason];
  if (!handler) throw new Error(`Unknown service failure reason: ${result.reason}`);
  return handler({ res, ...result });
}

async function listAccounts(req, res) {
  const result = await paymentService.listAccounts({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });

  if (!result.success) return sendFailure(res, result);
  if (result.audit) auditLog({ req, ...result.audit });
  return response.success(res, result.data);
}

async function createAccount(req, res) {
  const result = await paymentService.createAccount({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });

  if (!result.success) return sendFailure(res, result);
  if (result.audit) auditLog({ req, ...result.audit });
  return response.created(res, result.data);
}

async function listPayments(req, res) {
  const result = await paymentService.listPayments({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });

  if (!result.success) return sendFailure(res, result);
  if (result.audit) auditLog({ req, ...result.audit });
  return response.paginated(res, result.data, result.meta);
}

async function createPayment(req, res) {
  const result = await paymentService.createPayment({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });

  if (!result.success) return sendFailure(res, result);
  if (result.audit) auditLog({ req, ...result.audit });
  return response.created(res, result.data);
}

async function confirmPayment(req, res) {
  const result = await paymentService.confirmPayment({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });

  if (!result.success) return sendFailure(res, result);
  if (result.audit) auditLog({ req, ...result.audit });
  return response.success(res, result.data);
}

async function getPaymentsByReference(req, res) {
  const result = await paymentService.getPaymentsByReference({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });

  if (!result.success) return sendFailure(res, result);
  if (result.audit) auditLog({ req, ...result.audit });
  return response.success(res, result.data);
}

function paymentCtx(req) {
  return {
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  };
}

async function listExceptions(req, res) {
  const result = await holdPayment.listExceptions(paymentCtx(req));
  if (!result.success) return sendFailure(res, result);
  return response.paginated(res, result.data, result.meta);
}

async function resolveException(req, res) {
  const result = await holdPayment.resolveException(paymentCtx(req));
  if (!result.success) return sendFailure(res, result);
  if (result.audit) auditLog({ req, ...result.audit });
  return response.success(res, result.data);
}

async function getPayment(req, res) {
  const result = await holdPayment.getPayment(paymentCtx(req));
  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

async function getReceipt(req, res) {
  const result = await paymentService.getReceipt(paymentCtx(req));
  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

module.exports = {
  listAccounts,
  createAccount,
  listPayments,
  createPayment,
  confirmPayment,
  getPaymentsByReference,
  listExceptions,
  resolveException,
  getPayment,
  getReceipt,
};
