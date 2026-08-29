'use strict';

const packageService = require('./package.service');
const response = require('../../utils/response');

const FAILURE = {
  PACKAGES_GETINQUIRY_NOTFOUND_1: (r) => response.notFound(r.res, 'Package inquiry not found'),
  PACKAGES_GETINQUIRY_FORBIDDEN_2: (r) => response.forbidden(r.res, 'Branch access denied'),
  PACKAGES_CREATEINQUIRY_FORBIDDEN_1: (r) => response.forbidden(r.res, 'Branch access denied'),
  PACKAGES_CREATEINQUIRY_FORBIDDEN_2: (r) => response.forbidden(r.res, 'Customer is blocked'),
  PACKAGES_QUOTEINQUIRY_NOTFOUND_1: (r) => response.notFound(r.res, 'Package inquiry not found'),
  PACKAGES_QUOTEINQUIRY_BADREQUEST_2: (r) => response.badRequest(r.res, `Cannot quote a ${r.params.inquiry.status} inquiry`),
  PACKAGES_AUTOQUOTEINQUIRY_NOTFOUND_1: (r) => response.notFound(r.res, 'Package inquiry not found'),
  PACKAGES_AUTOQUOTEINQUIRY_BADREQUEST_2: (r) => response.badRequest(r.res, 'Inquiry has no services to price'),
  PACKAGES_AUTOQUOTEINQUIRY_FORBIDDEN_3: (r) => response.forbidden(r.res, 'Branch access denied'),
  PACKAGES_UPDATEINQUIRYSTATUS_NOTFOUND_1: (r) => response.notFound(r.res, 'Package inquiry not found'),
  PACKAGES_UPDATEINQUIRYSTATUS_BADREQUEST_2: (r) => response.badRequest(r.res, `Cannot transition from ${r.params.inquiry.status} to ${r.params.status}`),
  PACKAGES_ASSIGNINQUIRY_NOTFOUND_1: (r) => response.notFound(r.res, 'Package inquiry not found'),
};

function sendFailure(res, result) {
  const handler = FAILURE[result.reason];
  if (!handler) throw new Error(`Unknown service failure reason: ${result.reason}`);
  return handler({ res, ...result });
}

async function listInquiries(req, res) {
  const result = await packageService.listInquiries({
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

async function getInquiry(req, res) {
  const result = await packageService.getInquiry({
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

async function createInquiry(req, res) {
  const result = await packageService.createInquiry({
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

async function quoteInquiry(req, res) {
  const result = await packageService.quoteInquiry({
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

async function autoQuoteInquiry(req, res) {
  const result = await packageService.autoQuoteInquiry({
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

async function updateInquiryStatus(req, res) {
  const result = await packageService.updateInquiryStatus({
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

async function assignInquiry(req, res) {
  const result = await packageService.assignInquiry({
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

module.exports = {
  listInquiries,
  getInquiry,
  createInquiry,
  quoteInquiry,
  autoQuoteInquiry,
  updateInquiryStatus,
  assignInquiry,
};
