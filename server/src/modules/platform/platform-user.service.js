'use strict';

const crypto = require('crypto');
const db = require('../../config/database');
const userRepo = require('../../repositories/user.repository');
const tenantRepo = require('../../repositories/tenant.repository');
const { hashPassword } = require('../../utils/password');
const { ROLES } = require('../../config/constants');
const { queueNotification } = require('../../utils/notificationService');
const { CHANNELS, RECIPIENT_TYPES, TEMPLATE_KEYS } = require('../../config/notifications');

const MANAGED_ROLES = [
  ROLES.SYSTEM_ADMIN,
  ROLES.OWNER,
  ROLES.MANAGER,
  ROLES.DISPATCH_OFFICER,
  ROLES.STAFF,
];

const BRANCH_SCOPED_ROLES = [
  ROLES.MANAGER,
  ROLES.DISPATCH_OFFICER,
  ROLES.STAFF,
];

function generateTemporaryPassword() {
  // URL-safe, high-entropy password; users are forced to replace it at first login.
  return crypto.randomBytes(15).toString('base64url');
}

function normalizeBranchIds(branchIds) {
  if (!Array.isArray(branchIds)) return [];
  return [...new Set(branchIds.filter(Boolean).map(String))];
}

async function validateScope({ role, tenantId, branchIds }) {
  if (!MANAGED_ROLES.includes(role)) {
    return { success: false, reason: 'INVALID_ROLE' };
  }

  if (role === ROLES.SYSTEM_ADMIN) {
    if (tenantId || normalizeBranchIds(branchIds).length) {
      return { success: false, reason: 'SYSTEM_ADMIN_SCOPE' };
    }
    return { success: true, tenant: null, branchIds: [] };
  }

  if (!tenantId) return { success: false, reason: 'TENANT_REQUIRED' };

  const tenant = await tenantRepo.findById(tenantId);
  if (!tenant) return { success: false, reason: 'TENANT_NOT_FOUND' };

  const selectedBranches = normalizeBranchIds(branchIds);
  if (role === ROLES.OWNER) {
    return { success: true, tenant, branchIds: [] };
  }

  if (BRANCH_SCOPED_ROLES.includes(role) && selectedBranches.length === 0) {
    return { success: false, reason: 'BRANCH_REQUIRED' };
  }

  if (selectedBranches.length) {
    const placeholders = selectedBranches.map(() => '?').join(',');
    const rows = await db.query(
      `SELECT branch_id FROM branches
        WHERE tenant_id = ?
          AND is_active = 1
          AND branch_id IN (${placeholders})`,
      [tenantId, ...selectedBranches],
    );
    const valid = new Set(rows.map((r) => r.branch_id));
    const invalid = selectedBranches.filter((id) => !valid.has(id));
    if (invalid.length) return { success: false, reason: 'INVALID_BRANCH', branchIds: invalid };
  }

  return { success: true, tenant, branchIds: selectedBranches };
}

async function notifyCredentials({ user, temporaryPassword }) {
  const variables = {
    email: user.email,
    temporary_password: temporaryPassword,
    role: user.role.replace(/_/g, ' '),
  };

  try {
    const notificationId = await queueNotification({
      tenantId: user.tenant_id,
      recipientType: RECIPIENT_TYPES.USER,
      recipientId: user.user_id,
      channel: CHANNELS.EMAIL,
      templateKey: TEMPLATE_KEYS.WELCOME,
      variables,
    });
    return { queued: true, notificationId };
  } catch (err) {
    return { queued: false, error: err.message };
  }
}

async function replaceBranchAssignments({ userId, tenantId, branchIds, assignedBy }) {
  await db.withTransaction(async (conn) => {
    await db.query('DELETE FROM user_branch_assignments WHERE user_id = ?', [userId], conn);

    for (const branchId of branchIds) {
      const assignmentId = crypto.randomUUID();
      await db.query(
        `INSERT INTO user_branch_assignments
          (assignment_id, user_id, tenant_id, branch_id, assigned_by)
         VALUES (?, ?, ?, ?, ?)`,
        [assignmentId, userId, tenantId, branchId, assignedBy ?? null],
        conn,
      );
    }
  });
}

async function listSystemUsers({ role, tenantId, status, page = 1, limit = 20, search = '' }) {
  return userRepo.findAllUsers({ role, tenantId, status, page, limit, search });
}

async function getSystemUser(userId) {
  const user = await userRepo.findById(userId);
  if (!user) return { success: false, reason: 'NOT_FOUND' };

  const branches = await userRepo.getBranchAssignments(userId);

  return {
    success: true,
    user: {
      userId: user.user_id,
      role: user.role,
      tenantId: user.tenant_id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      status: user.status,
      mustChangePassword: Boolean(user.must_change_password),
      branchIds: branches.map((b) => b.branch_id),
      branches,
      totpEnabled: Boolean(user.totp_enabled),
      lastLoginAt: user.last_login_at,
      createdAt: user.created_at,
      emailVerified: Boolean(user.email_verified),
    },
  };
}

async function listUserOptions() {
  return userRepo.listUserOptions();
}

async function createSystemUser({ name, email, phone, role, tenantId, branchIds, createdBy }) {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await userRepo.findByEmail(normalizedEmail);
  if (existing) return { success: false, reason: 'EMAIL_TAKEN' };

  const scope = await validateScope({ role, tenantId, branchIds });
  if (!scope.success) return scope;

  const generatedPassword = generateTemporaryPassword();
  const passwordHash = await hashPassword(generatedPassword);

  const userId = await userRepo.create({
    tenantId: role === ROLES.SYSTEM_ADMIN ? null : tenantId,
    role,
    name: name.trim(),
    email: normalizedEmail,
    phone: phone?.trim() || null,
    passwordHash,
    status: 'active',
    createdBy: createdBy ?? null,
  });

  await userRepo.update(userId, {
    must_change_password: true,
    password_changed_at: null,
  });

  if (scope.branchIds.length) {
    await replaceBranchAssignments({
      userId,
      tenantId,
      branchIds: scope.branchIds,
      assignedBy: createdBy,
    });
  }

  const user = await userRepo.findById(userId);
  const notification = await notifyCredentials({ user, temporaryPassword: generatedPassword });

  return {
    success: true,
    userId,
    name: name.trim(),
    email: normalizedEmail,
    role,
    tenantId: user.tenant_id,
    branchIds: scope.branchIds,
    generatedPassword,
    notification,
  };
}

async function updateSystemUser({ userId, body, actingUserId }) {
  const user = await userRepo.findById(userId);
  if (!user) return { success: false, reason: 'NOT_FOUND' };

  const nextRole = body.role ?? user.role;
  const nextTenantId = body.tenantId !== undefined ? body.tenantId : user.tenant_id;
  const nextBranchIds = body.branchIds !== undefined
    ? normalizeBranchIds(body.branchIds)
    : (await userRepo.getBranchAssignments(userId)).map((b) => b.branch_id);

  if (userId === actingUserId && body.status && body.status !== 'active') {
    return { success: false, reason: 'SELF_STATUS_CHANGE' };
  }

  const scope = await validateScope({
    role: nextRole,
    tenantId: nextTenantId,
    branchIds: nextBranchIds,
  });
  if (!scope.success) return scope;

  const fields = {};
  if (body.name !== undefined) fields.name = body.name.trim();
  if (body.phone !== undefined) fields.phone = body.phone?.trim() || null;
  if (body.status !== undefined) fields.status = body.status;

  if (nextRole !== user.role || nextTenantId !== user.tenant_id) {
    fields.role = nextRole;
    fields.tenant_id = nextRole === ROLES.SYSTEM_ADMIN ? null : nextTenantId;
  }

  // userRepo.update has an explicit allowlist; extend it for platform role/scope changes below.
  if (Object.keys(fields).length) await userRepo.update(userId, fields);

  if (nextRole === ROLES.SYSTEM_ADMIN) {
    await db.query('DELETE FROM user_branch_assignments WHERE user_id = ?', [userId]);
  } else {
    await replaceBranchAssignments({
      userId,
      tenantId: nextTenantId,
      branchIds: scope.branchIds,
      assignedBy: actingUserId,
    });
  }

  return {
    success: true,
    fields,
    role: nextRole,
    tenantId: nextTenantId,
    branchIds: scope.branchIds,
  };
}

async function resetSystemUserPassword({ userId }) {
  const user = await userRepo.findById(userId);
  if (!user) return { success: false, reason: 'NOT_FOUND' };

  const generatedPassword = generateTemporaryPassword();
  const passwordHash = await hashPassword(generatedPassword);

  await userRepo.update(userId, {
    password_hash: passwordHash,
    password_changed_at: null,
    must_change_password: true,
    failed_login_attempts: 0,
    locked_until: null,
  });

  const refreshed = await userRepo.findById(userId);
  const notification = await notifyCredentials({
    user: refreshed,
    temporaryPassword: generatedPassword,
  });

  return {
    success: true,
    generatedPassword,
    notification,
  };
}

module.exports = {
  listSystemUsers,
  getSystemUser,
  listUserOptions,
  createSystemUser,
  updateSystemUser,
  resetSystemUserPassword,
};
