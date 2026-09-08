'use strict';

const serviceService = require('./service.service');
const { auditLog } = require('../../middleware/auditLogger');
const response = require('../../utils/response');

const FAILURE = {
  SERVICES_LISTSERVICESBYBRANCH_FORBIDDEN_1: (r) => response.forbidden(r.res, 'Branch access denied'),
  SERVICES_GETSERVICE_NOTFOUND_1: (r) => response.notFound(r.res, 'Service not found'),
  SERVICES_UPDATESERVICE_NOTFOUND_1: (r) => response.notFound(r.res, 'Service not found'),
  SERVICES_ASSIGNSERVICETOBRANCH_NOTFOUND_1: (r) => response.notFound(r.res, 'Service not found'),
  SERVICES_ASSIGNSERVICETOBRANCH_NOTFOUND_2: (r) => response.notFound(r.res, 'Branch not found'),
  SERVICES_ASSIGNSERVICETOBRANCH_FORBIDDEN_3: (r) => response.forbidden(r.res, 'Branch access denied'),
  SERVICES_REMOVESERVICEFROMBRANCH_FORBIDDEN_1: (r) => response.forbidden(r.res, 'Branch access denied'),
  SERVICES_CREATESERVICE_FORBIDDEN_1: (r) => response.forbidden(r.res, 'You can only assign services to your branches'),
  SERVICES_CREATESERVICE_BADREQUEST_2: (r) => response.badRequest(r.res, 'Assign the service to at least one of your branches'),
  SERVICES_UPDATESERVICE_FORBIDDEN_2: (r) => response.forbidden(r.res, 'You can only assign services to your branches'),
  SERVICES_UPDATESERVICE_BADREQUEST_3: (r) => response.badRequest(r.res, 'Assign the service to at least one of your branches'),
};

function sendFailure(res, result) {
  const handler = FAILURE[result.reason];
  if (!handler) throw new Error(`Unknown service failure reason: ${result.reason}`);
  return handler({ res, ...result });
}

async function listCategories(req, res) {
  const result = await serviceService.listCategories({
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

async function createCategory(req, res) {
  const result = await serviceService.createCategory({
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

async function listServices(req, res) {
  const result = await serviceService.listServices({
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

async function listServicesByBranch(req, res) {
  const result = await serviceService.listServicesByBranch({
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

async function getService(req, res) {
  const result = await serviceService.getService({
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

async function createService(req, res) {
  const result = await serviceService.createService({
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

async function updateService(req, res) {
  const result = await serviceService.updateService({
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

async function assignServiceToBranch(req, res) {
  const result = await serviceService.assignServiceToBranch({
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

async function removeServiceFromBranch(req, res) {
  const result = await serviceService.removeServiceFromBranch({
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
  return response.noContent(res);
}

module.exports = {
  listCategories,
  createCategory,
  listServices,
  listServicesByBranch,
  getService,
  createService,
  updateService,
  assignServiceToBranch,
  removeServiceFromBranch,
};
