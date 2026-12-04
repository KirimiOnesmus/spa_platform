'use strict';

const userService  = require('./user.service');
const { auditLog } = require('../../middleware/auditLogger');
const { AUDIT_ACTION } = require('../../config/constants');
const response = require('../../utils/response');

async function listUsers(req, res) {
  const { role, status, search, excludeRole, page, limit } = req.query;
  const { rows, total } = await userService.listUsers(req.tenant.tenantId, { role, status, search, excludeRole, page, limit }, req.userBranches ?? null);
  return response.paginated(res, rows, { total, page, limit });
}

async function getUser(req, res) {
  const result = await userService.getUserById({
    tenantId:   req.tenant.tenantId,
    actingUser: req.user,
    userId:     req.params.userId,
  });

  if (!result.success) {
    if (result.reason === 'NOT_FOUND') return response.notFound(res, 'User not found');
    return response.forbidden(res, 'Access denied');
  }

  return response.success(res, result.user);
}

async function createUser(req, res) {
  const result = await userService.createUser({
    tenantId:   req.tenant.tenantId,
    actingUser: req.user,
    userBranches: req.userBranches ?? null,
    body:       req.body,
  });

  if (!result.success) {
    if (result.reason === 'ROLE_ESCALATION') {
      return response.forbidden(res, 'Managers can only add general staff');
    }
    if (result.reason === 'EMAIL_TAKEN') {
      return response.conflict(res, 'A user with this email already exists');
    }
    if (result.reason === 'INVALID_BRANCH') {
      return response.badRequest(res, `Branch ${result.branchId} not found in your tenant`);
    }
    if (result.reason === 'BRANCH_FORBIDDEN') {
      return response.forbidden(res, 'You can only assign staff to your branches');
    }
    if (result.reason === 'BRANCH_REQUIRED') {
      return response.badRequest(res, 'Assign at least one of your branches');
    }
  }

  auditLog({
    req,
    action:     AUDIT_ACTION.USER_CREATED,
    targetType: 'user',
    targetId:   result.userId,
    changes:    { name: result.name, email: result.email, role: result.role, branchIds: result.branchIds },
  });

  return response.created(res, { userId: result.userId });
}

async function updateUser(req, res) {
  const { userId } = req.params;

  const result = await userService.updateUser({
    tenantId:   req.tenant.tenantId,
    actingUser: req.user,
    userId,
    body:       req.body,
  });

  if (!result.success) {
    if (result.reason === 'NOT_FOUND')          return response.notFound(res, 'User not found');
    if (result.reason === 'SELF_STATUS_CHANGE') return response.forbidden(res, 'Cannot change your own status');
    return response.forbidden(res, 'Access denied');
  }

  auditLog({
    req,
    action:     AUDIT_ACTION.USER_UPDATED,
    targetType: 'user',
    targetId:   userId,
    changes:    result.fields,
  });

  return response.success(res, { userId, updated: true });
}

async function assignBranch(req, res) {
  const { userId }   = req.params;
  const { branchId } = req.body;

  const result = await userService.assignBranch({
    tenantId:   req.tenant.tenantId,
    actingUser: req.user,
    userBranches: req.userBranches ?? null,
    userId,
    branchId,
  });

  if (!result.success) {
    if (result.reason === 'USER_NOT_FOUND')   return response.notFound(res, 'User not found');
    if (result.reason === 'BRANCH_NOT_FOUND') return response.notFound(res, 'Branch not found');
    if (result.reason === 'BRANCH_FORBIDDEN') return response.forbidden(res, 'You can only assign staff to your branches');
    if (result.reason === 'OWNER_NO_ASSIGNMENT_NEEDED') {
      return response.badRequest(res, 'Owners have access to all branches — no assignment needed');
    }
  }

  auditLog({
    req,
    action:     AUDIT_ACTION.USER_BRANCH_ASSIGNED,
    targetType: 'user',
    targetId:   userId,
    changes:    { branchId, branchName: result.branchName },
  });

  return response.created(res, { userId, branchId, assigned: true });
}

async function removeBranchAssignment(req, res) {
  const { userId, branchId } = req.params;

  const result = await userService.removeBranchAssignment({
    tenantId: req.tenant.tenantId,
    userId,
    branchId,
  });

  if (!result.success) {
    return response.notFound(res, 'User not found');
  }

  auditLog({
    req,
    action:     AUDIT_ACTION.USER_BRANCH_REMOVED,
    targetType: 'user',
    targetId:   userId,
    changes:    { branchId },
  });

  return response.noContent(res);
}

async function deactivateUser(req, res) {
  const { userId } = req.params;

  const result = await userService.deactivateUser({
    tenantId:   req.tenant.tenantId,
    actingUser: req.user,
    userId,
  });

  if (!result.success) {
    if (result.reason === 'NOT_FOUND')          return response.notFound(res, 'User not found');
    if (result.reason === 'SELF_DEACTIVATION')  return response.badRequest(res, 'You cannot deactivate your own account');
    if (result.reason === 'OWNER_PROTECTED')    return response.forbidden(res, 'Only System Admin can deactivate an owner account');
  }

  auditLog({
    req,
    action:     AUDIT_ACTION.USER_DEACTIVATED,
    targetType: 'user',
    targetId:   userId,
    changes:    { previousStatus: result.previousStatus },
  });

  return response.noContent(res);
}

module.exports = {
  listUsers,
  getUser,
  createUser,
  updateUser,
  assignBranch,
  removeBranchAssignment,
  deactivateUser,
};
