'use strict';

const catalogueService = require('./catalogue.service');
const { auditLog } = require('../../middleware/auditLogger');
const response = require('../../utils/response');

function ctxFrom(req) {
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

async function listPackages(req, res) {
  const result = await catalogueService.listPackages(ctxFrom(req));
  return response.paginated(res, result.data, result.meta);
}

async function getPackage(req, res) {
  const result = await catalogueService.getPackage(ctxFrom(req));
  if (!result.success) {
    if (result.reason === 'CATALOGUE_BRANCH_FORBIDDEN') return response.forbidden(res, 'You can only view packages for your branches');
    return response.notFound(res, 'Package not found');
  }
  return response.success(res, result.data);
}

async function createPackage(req, res) {
  const result = await catalogueService.createPackage(ctxFrom(req));
  if (!result.success) {
    if (result.reason === 'CATALOGUE_BRANCH_FORBIDDEN') return response.forbidden(res, 'You can only add packages for your assigned branches');
    return response.badRequest(res, 'Could not create package');
  }
  if (result.audit) auditLog({ req, ...result.audit });
  return response.created(res, result.data);
}

async function updatePackage(req, res) {
  const result = await catalogueService.updatePackage(ctxFrom(req));
  if (!result.success) {
    if (result.reason === 'CATALOGUE_BRANCH_FORBIDDEN') return response.forbidden(res, 'You can only edit packages for your assigned branches');
    return response.notFound(res, 'Package not found');
  }
  return response.success(res, result.data);
}

async function deactivatePackage(req, res) {
  const result = await catalogueService.deactivatePackage(ctxFrom(req));
  if (!result.success) {
    if (result.reason === 'CATALOGUE_BRANCH_FORBIDDEN') return response.forbidden(res, 'You can only hide packages for your assigned branches');
    return response.notFound(res, 'Package not found');
  }
  return response.success(res, result.data);
}

module.exports = { listPackages, getPackage, createPackage, updatePackage, deactivatePackage };
