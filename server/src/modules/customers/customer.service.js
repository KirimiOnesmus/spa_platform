'use strict';

const customerRepo = require('../../repositories/customer.repository');

function hasBranchAccess(branchId, userBranches) {
  return userBranches === null || userBranches.includes(branchId);
}

async function listCustomers(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { search, status, page, limit } = ctxQuery;
  const { rows, total } = await customerRepo.findByTenant(ctxTenantId, { search, status, page, limit });
  return { success: true, data: rows, meta: { total, page, limit } };
}

async function getCustomer(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const customer = await customerRepo.findTenantCustomerById(ctxParams.tenantCustomerId, ctxTenantId);
  if (!customer) return { success: false, reason: 'CUSTOMERS_GETCUSTOMER_NOTFOUND_1' };
  return { success: true, data: customer };
}

async function getCustomerHistory(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { tenantCustomerId } = ctxParams;
  const customer = await customerRepo.findTenantCustomerById(tenantCustomerId, ctxTenantId);
  if (!customer) return { success: false, reason: 'CUSTOMERS_GETCUSTOMERHISTORY_NOTFOUND_1' };
  const history = await customerRepo.getAppointmentHistory(tenantCustomerId, ctxTenantId, ctxQuery);
  return { success: true, data: history };
}

async function createCustomer(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { name, phone, email, marketingConsent } = ctxBody;
  const identity = await customerRepo.findOrCreateGlobalIdentity({ name, phone, email });
  const tc = await customerRepo.findOrCreateTenantCustomer({ tenantId: ctxTenantId, customerId: identity.customer_id });
  if (marketingConsent) {
    await customerRepo.update(tc.tenant_customer_id, ctxTenantId, { marketing_consent: 1 });
  }
  return { success: true, data: { tenantCustomerId: tc.tenant_customer_id, customerId: identity.customer_id } };
}

async function updateCustomer(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { tenantCustomerId } = ctxParams;
  const customer = await customerRepo.findTenantCustomerById(tenantCustomerId, ctxTenantId);
  if (!customer) return { success: false, reason: 'CUSTOMERS_UPDATECUSTOMER_NOTFOUND_1' };
  const fields = {};
  if (ctxBody.status           !== undefined) fields.status            = ctxBody.status;
  if (ctxBody.marketingConsent !== undefined) fields.marketing_consent = ctxBody.marketingConsent ? 1 : 0;
  if (ctxBody.notes            !== undefined) fields.notes             = ctxBody.notes;
  await customerRepo.update(tenantCustomerId, ctxTenantId, fields);
  return { success: true, data: { tenantCustomerId, updated: true } };
}

module.exports = {
  listCustomers,
  getCustomer,
  getCustomerHistory,
  createCustomer,
  updateCustomer,
};
