'use strict';

const customerService = require('./customer.service');
const response = require('../../utils/response');

const FAILURE = {
  CUSTOMERS_GETCUSTOMER_NOTFOUND_1: (r) => response.notFound(r.res, 'Customer not found'),
  CUSTOMERS_GETCUSTOMERHISTORY_NOTFOUND_1: (r) => response.notFound(r.res, 'Customer not found'),
  CUSTOMERS_UPDATECUSTOMER_NOTFOUND_1: (r) => response.notFound(r.res, 'Customer not found'),
  CUSTOMERS_REWARD_NOTFOUND_1: (r) => response.notFound(r.res, 'Customer not found'),
};

function sendFailure(res, result) {
  const handler = FAILURE[result.reason];
  if (!handler) throw new Error(`Unknown service failure reason: ${result.reason}`);
  return handler({ res, ...result });
}

async function listCustomers(req, res) {
  const result = await customerService.listCustomers({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });

  if (!result.success) return sendFailure(res, result);
  return response.paginated(res, result.data, result.meta);
}

async function getCustomer(req, res) {
  const result = await customerService.getCustomer({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });

  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

async function getCustomerHistory(req, res) {
  const result = await customerService.getCustomerHistory({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });

  if (!result.success) return sendFailure(res, result);
  return response.paginated(res, result.data, result.meta);
}

async function createCustomer(req, res) {
  const result = await customerService.createCustomer({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });

  if (!result.success) return sendFailure(res, result);
  return response.created(res, result.data);
}

async function updateCustomer(req, res) {
  const result = await customerService.updateCustomer({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });

  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

async function rewardCustomer(req, res) {
  const result = await customerService.rewardCustomer({
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxRole: req.user?.role,
    ctxUserBranches: req.userBranches ?? null,
    ctxParams: req.params,
    ctxQuery: req.query,
    ctxBody: req.body,
  });

  if (!result.success) return sendFailure(res, result);
  return response.created(res, result.data);
}

module.exports = {
  listCustomers,
  getCustomer,
  getCustomerHistory,
  createCustomer,
  updateCustomer,
  rewardCustomer,
};
