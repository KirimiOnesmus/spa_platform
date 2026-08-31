'use strict';

const branchService = require('./branch.service');
const { auditLog }  = require('../../middleware/auditLogger');
const { AUDIT_ACTION } = require('../../config/constants');
const response = require('../../utils/response');

async function listBranches(req, res) {
  const page  = parseInt(req.query.page  || '1',  10);
  const limit = Math.min(parseInt(req.query.limit || '20', 10), 100);

  const { rows, total } = await branchService.listBranches(
    req.tenant.tenantId,
    { page, limit, scope: req.query.scope },
    req.userBranches,
  );

  return response.paginated(res, rows, { total, page, limit });
}

async function getBranch(req, res) {
  const result = await branchService.getBranchById({
    ctxTenantId: req.tenant.tenantId,
    branchId: req.params.branchId,
  });

  if (!result.success) {
    if (result.reason === 'NOT_FOUND') return response.notFound(res, 'Branch not found');
    return response.forbidden(res, 'Access denied');
  }

  return response.success(res, result.branch);
}

async function createBranch(req, res) {
  const result = await branchService.createBranch(req.tenant.tenantId, req.body);

  auditLog({
    req,
    action:     AUDIT_ACTION.BRANCH_CREATED,
    targetType: 'branch',
    targetId:   result.branchId,
    changes:    { name: result.name, locationType: result.locationType },
  });

  return response.created(res, { branchId: result.branchId });
}

async function updateBranch(req, res) {
  const { branchId } = req.params;
  const tenantId = req.tenant.tenantId;

  const result = await branchService.updateBranch(branchId, tenantId, req.body);

  auditLog({
    req,
    action:     AUDIT_ACTION.BRANCH_UPDATED,
    targetType: 'branch',
    targetId:   branchId,
    changes:    result.fields,
  });

  return response.success(res, { branchId, updated: true });
}

async function deactivateBranch(req, res) {
  const { branchId } = req.params;

  await branchService.deactivateBranch(branchId, req.tenant.tenantId);

  auditLog({
    req,
    action:     AUDIT_ACTION.BRANCH_DEACTIVATED,
    targetType: 'branch',
    targetId:   branchId,
  });

  return response.noContent(res);
}

module.exports = {
  listBranches,
  getBranch,
  createBranch,
  updateBranch,
  deactivateBranch,
};