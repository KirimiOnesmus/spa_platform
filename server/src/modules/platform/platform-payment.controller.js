'use strict';

const service = require('./platform-payment.service');
const response = require('../../utils/response');
const { auditLog } = require('../../middleware/auditLogger');

async function listAccounts(req, res) {
  const result = await service.listAccounts({
    tenantId: req.query.tenantId,
    provider: req.query.provider,
    status: req.query.status,
    search: req.query.search,
    page: Number(req.query.page || 1),
    limit: Number(req.query.limit || 9),
  });
  return response.success(res, result.rows, { meta: { total: result.total, page: result.page, limit: result.limit, pages: result.pages, summary: result.summary, tenants: result.tenants } });
}

async function createAccount(req, res) {
  const result = await service.createAccount({ ...req.body, createdBy: req.user.userId });
  if (!result.success) {
    if (result.reason === 'TENANT_NOT_FOUND') return response.notFound(res, 'Tenant not found');
    if (result.reason === 'BRANCH_NOT_FOUND') return response.badRequest(res, 'Branch does not belong to this tenant');
    return response.badRequest(res, 'Invalid payment account configuration');
  }
  auditLog({ req, action: 'payment.account_created', targetType: 'payment_account', targetId: result.account.accountId, changes: { tenantId: req.body.tenantId, provider: req.body.provider, accountName: req.body.accountName } });
  return response.created(res, result.account);
}

async function updateAccount(req, res) {
  const result = await service.updateAccount(req.params.accountId, req.body);
  if (!result.success) {
    if (result.reason === 'NOT_FOUND') return response.notFound(res, 'Payment account not found');
    if (result.reason === 'BRANCH_NOT_FOUND') return response.badRequest(res, 'Branch does not belong to this tenant');
    return response.badRequest(res, 'Invalid payment account configuration');
  }
  auditLog({ req, action: 'payment.account_updated', targetType: 'payment_account', targetId: req.params.accountId, changes: { ...req.body, credentials: req.body.credentials ? '[REDACTED]' : undefined } });
  return response.success(res, result.account);
}

async function getAccount(req, res) {
  const account = await service.getAccount(req.params.accountId);
  if (!account) return response.notFound(res, 'Payment account not found');
  return response.success(res, account);
}

module.exports = { listAccounts, createAccount, updateAccount, getAccount };
