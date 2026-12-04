'use strict';

const userRepo   = require('../../repositories/user.repository');
const branchRepo = require('../../repositories/branch.repository');
const { hashPassword } = require('../../utils/password');
const { ROLES } = require('../../config/constants');
const { hasBranchAccess, assertBranchIdsInScope } = require('../../utils/branchAccess');

function tenantOf(args) {
  return args.ctxTenantId ?? args.tenantId;
}

async function listUsers(ctxTenantId, { role, status, search, excludeRole, page, limit }, userBranches) {
  const branchIds = userBranches === null ? undefined : userBranches;
  const { rows, total } = await userRepo.findByTenant(ctxTenantId, { role, status, search, excludeRole, branchIds, page, limit });
  return { rows, total };
}

async function getUserById(args) {
  const ctxTenantId = tenantOf(args);
  const { actingUser, userId } = args;
  const user = await userRepo.findById(userId);

  if (!user) {
    return { success: false, reason: 'NOT_FOUND' };
  }

  if (user.tenant_id !== ctxTenantId) {
    return { success: false, reason: 'FORBIDDEN' };
  }

  if (actingUser.role === ROLES.STAFF && actingUser.userId !== user.user_id) {
    return { success: false, reason: 'FORBIDDEN' };
  }

  const branches = await userRepo.getBranchAssignments(user.user_id);

  return {
    success: true,
    user: {
      userId:      user.user_id,
      tenantId:    user.tenant_id,
      role:        user.role,
      name:        user.name,
      email:       user.email,
      phone:       user.phone,
      jobTitle:    user.job_title,
      photoUrl:    user.photo_url,
      status:      user.status,
      totpEnabled: user.totp_enabled,
      lastLoginAt: user.last_login_at,
      createdAt:   user.created_at,
      branches,
    },
  };
}

async function createUser(args) {
  const ctxTenantId = tenantOf(args);
  const { actingUser, userBranches, body } = args;
  const { name, email, phone, role, password, branchIds, jobTitle, photoUrl } = body;

  if (actingUser.role === ROLES.MANAGER && (role === ROLES.MANAGER || role === ROLES.DISPATCH_OFFICER)) {
    return { success: false, reason: 'ROLE_ESCALATION' };
  }

  const existing = await userRepo.findByEmail(email);
  if (existing) {
    return { success: false, reason: 'EMAIL_TAKEN' };
  }

  if (branchIds?.length) {
    for (const branchId of branchIds) {
      const branch = await branchRepo.findById(branchId);
      if (!branch || branch.tenant_id !== ctxTenantId) {
        return { success: false, reason: 'INVALID_BRANCH', branchId };
      }
    }
    if (!assertBranchIdsInScope(branchIds, userBranches ?? null)) {
      return { success: false, reason: 'BRANCH_FORBIDDEN' };
    }
  } else if (actingUser.role === ROLES.MANAGER) {
    return { success: false, reason: 'BRANCH_REQUIRED' };
  }

  const passwordHash = await hashPassword(password);

  const userId = await userRepo.create({
    tenantId: ctxTenantId,
    role,
    name,
    email,
    phone,
    jobTitle,
    photoUrl,
    passwordHash,
    status:    'active',
    createdBy: actingUser.userId,
    mustChangePassword: true,
  });

  if (branchIds?.length) {
    for (const branchId of branchIds) {
      await userRepo.assignBranch({ userId, tenantId: ctxTenantId, branchId, assignedBy: actingUser.userId });
    }
  }

  return { success: true, userId, name, email, role, branchIds, jobTitle };
}

async function updateUser(args) {
  const ctxTenantId = tenantOf(args);
  const { actingUser, userId, body } = args;
  const user = await userRepo.findById(userId);
  if (!user)                       return { success: false, reason: 'NOT_FOUND' };
  if (user.tenant_id !== ctxTenantId) return { success: false, reason: 'FORBIDDEN' };

  if (actingUser.role === ROLES.STAFF) {
    if (actingUser.userId !== userId)  return { success: false, reason: 'FORBIDDEN' };
    if (body.status !== undefined)     return { success: false, reason: 'SELF_STATUS_CHANGE' };
  }

  if (actingUser.role === ROLES.MANAGER && user.role === ROLES.OWNER) {
    return { success: false, reason: 'FORBIDDEN' };
  }

  const fields = {};
  if (body.name     !== undefined) fields.name      = body.name;
  if (body.phone    !== undefined) fields.phone     = body.phone;
  if (body.status   !== undefined) fields.status    = body.status;
  if (body.jobTitle !== undefined) fields.job_title = body.jobTitle;
  if (body.photoUrl !== undefined) fields.photo_url = body.photoUrl || null;
  if (body.role     !== undefined && actingUser.role === ROLES.OWNER) fields.role = body.role;

  await userRepo.update(userId, fields);

  return { success: true, fields };
}

async function assignBranch(args) {
  const ctxTenantId = tenantOf(args);
  const { actingUser, userBranches, userId, branchId } = args;
  const [user, branch] = await Promise.all([
    userRepo.findById(userId),
    branchRepo.findById(branchId),
  ]);

  if (!user   || user.tenant_id   !== ctxTenantId) return { success: false, reason: 'USER_NOT_FOUND' };
  if (!branch || branch.tenant_id !== ctxTenantId) return { success: false, reason: 'BRANCH_NOT_FOUND' };
  if (!hasBranchAccess(branchId, userBranches ?? null)) return { success: false, reason: 'BRANCH_FORBIDDEN' };

  if (user.role === ROLES.OWNER) {
    return { success: false, reason: 'OWNER_NO_ASSIGNMENT_NEEDED' };
  }

  await userRepo.assignBranch({ userId, tenantId: ctxTenantId, branchId, assignedBy: actingUser.userId });

  return { success: true, branchName: branch.name };
}

async function removeBranchAssignment(args) {
  const ctxTenantId = tenantOf(args);
  const { userId, branchId } = args;
  const user = await userRepo.findById(userId);
  if (!user || user.tenant_id !== ctxTenantId) {
    return { success: false, reason: 'NOT_FOUND' };
  }

  await userRepo.removeBranchAssignment({ userId, branchId });

  return { success: true };
}

async function deactivateUser(args) {
  const ctxTenantId = tenantOf(args);
  const { actingUser, userId } = args;
  const user = await userRepo.findById(userId);
  if (!user || user.tenant_id !== ctxTenantId) {
    return { success: false, reason: 'NOT_FOUND' };
  }

  if (userId === actingUser.userId) {
    return { success: false, reason: 'SELF_DEACTIVATION' };
  }

  if (user.role === ROLES.OWNER && actingUser.role !== ROLES.SYSTEM_ADMIN) {
    return { success: false, reason: 'OWNER_PROTECTED' };
  }

  await userRepo.update(userId, { status: 'inactive' });

  return { success: true, previousStatus: user.status };
}

module.exports = {
  listUsers,
  getUserById,
  createUser,
  updateUser,
  assignBranch,
  removeBranchAssignment,
  deactivateUser,
};
