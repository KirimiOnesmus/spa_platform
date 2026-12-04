'use strict';

const customerRepo = require('../../repositories/customer.repository');
const contactMethodRepo = require('../../repositories/contactMethod.repository');
const promotionRepo = require('../../repositories/promotion.repository');
const { queueNotification } = require('../../utils/notificationService');
const { TEMPLATE_KEYS } = require('../../config/notifications');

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
  const contactMethods = await contactMethodRepo.listByCustomer(customer.tenant_customer_id, ctxTenantId);
  return { success: true, data: { ...customer, contactMethods } };
}

async function getCustomerHistory(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { tenantCustomerId } = ctxParams;
  const customer = await customerRepo.findTenantCustomerById(tenantCustomerId, ctxTenantId);
  if (!customer) return { success: false, reason: 'CUSTOMERS_GETCUSTOMERHISTORY_NOTFOUND_1' };
  const { rows, total } = await customerRepo.getAppointmentHistory(tenantCustomerId, ctxTenantId, ctxQuery);
  return { success: true, data: rows, meta: { total, page: ctxQuery.page, limit: ctxQuery.limit } };
}

async function createCustomer(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { name, phone, email, marketingConsent } = ctxBody;
  const identity = await customerRepo.findOrCreateGlobalIdentity({ name, phone, email });
  const tc = await customerRepo.findOrCreateTenantCustomer({ tenantId: ctxTenantId, customerId: identity.customer_id });
  await contactMethodRepo.upsertFromIdentity({
    tenantId: ctxTenantId,
    tenantCustomerId: tc.tenant_customer_id,
    phone,
    email,
  });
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

async function rewardCustomer(ctx) {
  const { ctxTenantId, ctxUserId, ctxParams, ctxBody } = ctx;
  const customer = await customerRepo.findTenantCustomerById(ctxParams.tenantCustomerId, ctxTenantId);
  if (!customer) return { success: false, reason: 'CUSTOMERS_REWARD_NOTFOUND_1' };

  const validFrom = new Date();
  const validTo = new Date(Date.now() + (ctxBody.validDays || 30) * 24 * 60 * 60 * 1000);
  const promoCode = `RWD${String(Date.now()).slice(-6)}`;
  const label = ctxBody.discountType === 'percentage'
    ? `${ctxBody.discountValue}% off`
    : `KES ${ctxBody.discountValue} off`;

  const promotionId = await promotionRepo.create({
    tenantId: ctxTenantId,
    tenantCustomerId: customer.tenant_customer_id,
    name: `Reward for ${customer.name}`,
    description: ctxBody.message || `Personal reward: ${label}`,
    promoCode,
    discountType: ctxBody.discountType,
    discountValue: ctxBody.discountValue,
    usageLimit: 1,
    perCustomerLimit: 1,
    appliesTo: 'all',
    validFrom: validFrom.toISOString().slice(0, 19).replace('T', ' '),
    validTo: validTo.toISOString().slice(0, 19).replace('T', ' '),
    createdBy: ctxUserId,
  });

  const channels = ctxBody.channels?.length ? ctxBody.channels : ['sms'];
  for (const channel of channels) {
    try {
      await queueNotification({
        tenantId: ctxTenantId,
        recipientType: 'customer',
        recipientId: customer.tenant_customer_id,
        channel,
        templateKey: TEMPLATE_KEYS.CUSTOMER_REWARD,
        variables: {
          customer_name: customer.name,
          reward: label,
          promo_code: promoCode,
          message: ctxBody.message || `You have received ${label}. Use code ${promoCode}.`,
        },
      });
    } catch {
      // Channel may not be configured; the reward still exists.
    }
  }

  return { success: true, data: { promotionId, promoCode, label } };
}

module.exports = {
  listCustomers,
  getCustomer,
  getCustomerHistory,
  createCustomer,
  updateCustomer,
  rewardCustomer,
};
