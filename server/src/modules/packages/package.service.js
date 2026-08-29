'use strict';

const { generateActionToken }  = require('../../utils/actionToken');
const packageRepo    = require('../../repositories/package.repository');
const customerRepo   = require('../../repositories/customer.repository');
const { resolvePriceBatch } = require('../../utils/pricingEngine');
const notifyEvents   = require('../../utils/notifyEvents');

function hasBranchAccess(branchId, userBranches) {
  return userBranches === null || userBranches.includes(branchId);
}

async function listInquiries(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { rows, total } = await packageRepo.findByTenant(ctxTenantId, ctxQuery);
  return { success: true, data: rows, meta: { total, page: ctxQuery.page, limit: ctxQuery.limit } };
}

async function getInquiry(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const inquiry = await packageRepo.findById(ctxParams.inquiryId, ctxTenantId);
  if (!inquiry) return { success: false, reason: 'PACKAGES_GETINQUIRY_NOTFOUND_1' };
  if (inquiry.branch_id && !hasBranchAccess(inquiry.branch_id, ctxUserBranches)) {
    return { success: false, reason: 'PACKAGES_GETINQUIRY_FORBIDDEN_2' };
  }
  return { success: true, data: inquiry };
}

async function createInquiry(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { customerPhone, customerName, customerEmail, branchId,
          title, description, notes, assignedTo, services } = ctxBody;

  if (branchId && !hasBranchAccess(branchId, ctxUserBranches)) return { success: false, reason: 'PACKAGES_CREATEINQUIRY_FORBIDDEN_1' };

  const identity = await customerRepo.findOrCreateGlobalIdentity({ name: customerName, phone: customerPhone, email: customerEmail });
  const tc       = await customerRepo.findOrCreateTenantCustomer({ ctxTenantId, customerId: identity.customer_id });

  if (tc.status === 'blocked') return { success: false, reason: 'PACKAGES_CREATEINQUIRY_FORBIDDEN_2' };

  const inquiryId = await packageRepo.create({
    ctxTenantId, branchId, tenantCustomerId: tc.tenant_customer_id,
    title, description, notes, services, assignedTo,
    createdBy: ctxUserId,
  });

  return { success: true, data: { inquiryId } };
}

async function quoteInquiry(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { inquiryId } = ctxParams;
  const inquiry = await packageRepo.findById(inquiryId, ctxTenantId);
  if (!inquiry) return { success: false, reason: 'PACKAGES_QUOTEINQUIRY_NOTFOUND_1' };
  if (!['pending'].includes(inquiry.status)) {
    return { success: false, reason: 'PACKAGES_QUOTEINQUIRY_BADREQUEST_2', params: { inquiry: inquiry } };
  }

  await packageRepo.addQuote(inquiryId, ctxTenantId, {
    ...ctxBody, changedBy: ctxUserId,
  });


  const rawToken = await generateActionToken({
    tenantId:          ctxTenantId,
    tenantCustomerId:  inquiry.tenant_customer_id,
    actionType:        'package_view',
    referenceType:     'package_inquiry',
    referenceId:       inquiryId,
  });


  notifyEvents.onPackageQuoteSent({
    tenantCustomerId: inquiry.tenant_customer_id,
    title:            inquiry.title,
    quotedPrice:      ctxBody.quotedPrice,
    expiresAt:        ctxBody.expiresAt,
  }, rawToken, ctxTenantId).catch(() => {});

  return { success: true, data: { inquiryId, status: 'quoted', viewToken: rawToken } };
}

async function autoQuoteInquiry(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { inquiryId } = ctxParams;
  const { date, time, branchId } = ctxBody;

  const inquiry = await packageRepo.findById(inquiryId, ctxTenantId);
  if (!inquiry) return { success: false, reason: 'PACKAGES_AUTOQUOTEINQUIRY_NOTFOUND_1' };
  if (!inquiry.services?.length) return { success: false, reason: 'PACKAGES_AUTOQUOTEINQUIRY_BADREQUEST_2' };
  if (!hasBranchAccess(branchId, ctxUserBranches)) return { success: false, reason: 'PACKAGES_AUTOQUOTEINQUIRY_FORBIDDEN_3' };

  const priceItems = inquiry.services.map(s => ({
    serviceId: s.service_id, branchId, date, time,
  }));

  const prices    = await resolvePriceBatch(priceItems, ctxTenantId);
  const breakdown = inquiry.services.map((svc, i) => ({
    serviceId:      svc.service_id,
    serviceName:    svc.service_name,
    quantity:       svc.quantity,
    unitPrice:      prices[i].effectivePrice,
    total:          parseFloat((prices[i].effectivePrice * svc.quantity).toFixed(2)),
    appliedRule:    prices[i].appliedRule,
  }));

  const quotedPrice = parseFloat(breakdown.reduce((sum, b) => sum + b.total, 0).toFixed(2));

  return { success: true, data: { breakdown, quotedPrice, date, time, branchId } };
}

async function updateInquiryStatus(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { inquiryId } = ctxParams;
  const { status, notes, scheduledDate, scheduledTime, finalPrice } = ctxBody;

  const inquiry = await packageRepo.findById(inquiryId, ctxTenantId);
  if (!inquiry) return { success: false, reason: 'PACKAGES_UPDATEINQUIRYSTATUS_NOTFOUND_1' };

  const transitions = {
    pending:      ['quoted','cancelled'],
    quoted:       ['accepted','cancelled'],
    accepted:     ['deposit_paid','confirmed','cancelled'],
    deposit_paid: ['confirmed','cancelled'],
    confirmed:    ['completed','cancelled'],
    completed:    [],
    cancelled:    [],
  };

  if (!transitions[inquiry.status]?.includes(status)) {
    return { success: false, reason: 'PACKAGES_UPDATEINQUIRYSTATUS_BADREQUEST_2', params: { inquiry: inquiry, status: status } };
  }

  const extraFields = {};
  if (scheduledDate) extraFields.scheduled_date = scheduledDate;
  if (scheduledTime) extraFields.scheduled_time = scheduledTime;
  if (finalPrice)    extraFields.final_price     = finalPrice;
  if (status === 'deposit_paid') extraFields.deposit_paid = 1;

  await packageRepo.updateStatus(inquiryId, ctxTenantId, {
    newStatus: status, changedBy: ctxUserId, notes, extraFields,
  });

  return { success: true, data: { inquiryId, status } };
}

async function assignInquiry(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { inquiryId } = ctxParams;
  const inquiry = await packageRepo.findById(inquiryId, ctxTenantId);
  if (!inquiry) return { success: false, reason: 'PACKAGES_ASSIGNINQUIRY_NOTFOUND_1' };

  await packageRepo.updateStatus(inquiryId, ctxTenantId, {
    newStatus:   inquiry.status,
    changedBy:   ctxUserId,
    extraFields: { assigned_to: ctxBody.assignedTo },
  });

  return { success: true, data: { inquiryId, assignedTo: ctxBody.assignedTo } };
}

module.exports = {
  listInquiries,
  getInquiry,
  createInquiry,
  quoteInquiry,
  autoQuoteInquiry,
  updateInquiryStatus,
  assignInquiry,
};
