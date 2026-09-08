'use strict';

const aiService = require('./ai.service');
const response = require('../../utils/response');

function ctx(req) {
  return {
    ctxTenantId: req.tenant?.tenantId,
    ctxUserId: req.user?.userId,
    ctxQuery: req.query,
    ctxParams: req.params,
    ctxBody: req.body,
  };
}

async function listActivity(req, res) {
  const result = await aiService.listActivity(ctx(req));
  return response.paginated(res, result.data, result.meta);
}

async function listPlatformActivity(req, res) {
  const result = await aiService.listPlatformActivity(ctx(req));
  return response.paginated(res, result.data, result.meta);
}

async function listPlatformTenants(req, res) {
  const result = await aiService.listPlatformTenants(ctx(req));
  return response.paginated(res, result.data, result.meta);
}

async function updateTenantAi(req, res) {
  const result = await aiService.updateTenantAi(ctx(req));
  if (!result.success) return response.badRequest(res, result.message || 'Change the tenant plan to enable or disable the assistant');
  return response.success(res, result.data);
}

async function listPlatformHandoffs(req, res) {
  const result = await aiService.listPlatformHandoffs(ctx(req));
  return response.paginated(res, result.data, result.meta);
}

async function getConfig(req, res) {
  const result = await aiService.getConfig(ctx(req));
  return response.success(res, result.data);
}

async function updateConfig(req, res) {
  const result = await aiService.updateConfig(ctx(req));
  return response.success(res, result.data);
}

async function getStatus(req, res) {
  const result = await aiService.getStatus();
  return response.success(res, result.data);
}

module.exports = {
  listActivity,
  listPlatformActivity,
  listPlatformTenants,
  listPlatformHandoffs,
  updateTenantAi,
  getConfig,
  updateConfig,
  getStatus,
};
