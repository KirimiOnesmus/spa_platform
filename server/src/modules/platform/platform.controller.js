'use strict';

const platformService = require('./platform.service');
const platformCommunications = require('./platform-communications.service');
const platformUserService = require('./platform-user.service');
const { provisionTenant } = require('./platform.provision.service');
const { auditLog }    = require('../../middleware/auditLogger');
const { AUDIT_ACTION } = require('../../config/constants');
const response = require('../../utils/response');
const auditRepository = require('../../repositories/audit.repository');



async function getPlatformSettings(req, res) {
  const settings = await platformService.getPlatformSettings();
  return response.success(res, settings);
}

async function updatePlatformSettings(req, res) {
  const result = await platformService.updatePlatformSettings(req.body.settings, req.user.userId);
  if (!result.success) {
    if (result.reason === 'UNKNOWN_SETTING') return response.badRequest(res, `Unknown platform setting: ${result.key}`);
    return response.badRequest(res, `Invalid value for platform setting: ${result.key}`);
  }

  if (result.changed.length) {
    auditLog({
      req,
      action: AUDIT_ACTION.PLATFORM_SETTING_CHANGED,
      targetType: 'platform_setting',
      targetId: 'platform',
      changes: { keys: result.changed.map(item => item.key) },
    });
  }

  return response.success(res, { updated: result.changed.length, keys: result.changed.map(item => item.key) });
}

async function listSystemUsers(req, res) {
  const page = Number(req.query.page || 1);
  const limit = Number(req.query.limit || 20);
  const result = await platformUserService.listSystemUsers({
    search: req.query.search,
    role: req.query.role,
    tenantId: req.query.tenantId,
    status: req.query.status,
    page,
    limit,
  });
  return response.paginated(res, result.rows, { total: result.total, page, limit });
}


async function listAuditLogs(req, res) {
  const page = Number(req.query.page || 1);
  const limit = Number(req.query.limit || 25);
  const result = await auditRepository.findAll({
    page,
    limit,
    search: req.query.search,
    action: req.query.action,
    actorRole: req.query.actorRole,
    tenantId: req.query.tenantId,
    status: req.query.status,
    dateFrom: req.query.dateFrom,
    dateTo: req.query.dateTo,
  });

  return response.paginated(res, result.rows, { total: result.total, page, limit });
}

async function listUserOptions(req, res) {
  const result = await platformUserService.listUserOptions();
  return response.success(res, result);
}

async function getSystemUser(req, res) {
  const result = await platformUserService.getSystemUser(req.params.userId);
  if (!result.success) return response.notFound(res, 'System user not found');
  return response.success(res, result.user);
}

async function createSystemUser(req, res) {
  const result = await platformUserService.createSystemUser({
    ...req.body,
    createdBy: req.user.userId,
  });

  if (!result.success) {
    const messages = {
      EMAIL_TAKEN: 'A user with this email already exists',
      INVALID_ROLE: 'Invalid user role',
      SYSTEM_ADMIN_SCOPE: 'System Admin accounts cannot have a tenant or branch assignment',
      TENANT_REQUIRED: 'A tenant is required for this role',
      TENANT_NOT_FOUND: 'Tenant not found',
      BRANCH_REQUIRED: 'At least one branch is required for this role',
      INVALID_BRANCH: `One or more selected branches are invalid for the selected tenant`,
    };
    const message = messages[result.reason] ?? 'Unable to create user';
    if (result.reason === 'EMAIL_TAKEN') return response.conflict(res, message);
    if (['TENANT_NOT_FOUND', 'INVALID_BRANCH', 'TENANT_REQUIRED', 'BRANCH_REQUIRED', 'SYSTEM_ADMIN_SCOPE', 'INVALID_ROLE'].includes(result.reason)) {
      return response.badRequest(res, message);
    }
    return response.badRequest(res, message);
  }

  auditLog({
    req,
    action: AUDIT_ACTION.USER_CREATED,
    targetType: 'user',
    targetId: result.userId,
    changes: {
      name: result.name,
      email: result.email,
      role: result.role,
      tenantId: result.tenantId,
      branchIds: result.branchIds,
      notificationQueued: result.notification.queued,
    },
  });

  return response.created(res, {
    userId: result.userId,
    role: result.role,
    tenantId: result.tenantId,
    branchIds: result.branchIds,
    generatedPassword: result.generatedPassword,
    notification: result.notification,
  });
}

async function updateSystemUser(req, res) {
  const result = await platformUserService.updateSystemUser({
    userId: req.params.userId,
    body: req.body,
    actingUserId: req.user.userId,
  });

  if (!result.success) {
    if (result.reason === 'NOT_FOUND') return response.notFound(res, 'User not found');
    if (result.reason === 'SELF_STATUS_CHANGE') return response.forbidden(res, 'You cannot deactivate or suspend your own account');

    const messages = {
      INVALID_ROLE: 'Invalid user role',
      SYSTEM_ADMIN_SCOPE: 'System Admin accounts cannot have a tenant or branch assignment',
      TENANT_REQUIRED: 'A tenant is required for this role',
      TENANT_NOT_FOUND: 'Tenant not found',
      BRANCH_REQUIRED: 'At least one branch is required for this role',
      INVALID_BRANCH: 'One or more selected branches are invalid for the selected tenant',
    };
    return response.badRequest(res, messages[result.reason] ?? 'Unable to update user');
  }

  auditLog({
    req,
    action: result.fields?.role ? AUDIT_ACTION.USER_ROLE_CHANGED : AUDIT_ACTION.USER_UPDATED,
    targetType: 'user',
    targetId: req.params.userId,
    changes: {
      ...result.fields,
      tenantId: result.tenantId,
      branchIds: result.branchIds,
    },
  });

  return response.success(res, {
    userId: req.params.userId,
    updated: true,
    role: result.role,
    tenantId: result.tenantId,
    branchIds: result.branchIds,
  });
}

async function resetSystemUserPassword(req, res) {
  const result = await platformUserService.resetSystemUserPassword({
    userId: req.params.userId,
  });
  if (!result.success) return response.notFound(res, 'User not found');

  auditLog({
    req,
    action: AUDIT_ACTION.PASSWORD_RESET,
    targetType: 'user',
    targetId: req.params.userId,
    changes: { passwordReset: true, mustChangePassword: true },
  });

  return response.success(res, {
    userId: req.params.userId,
    passwordReset: true,
    generatedPassword: result.generatedPassword,
    notification: result.notification,
  });
}

async function listTenants(req, res) {
  const page   = parseInt(req.query.page  || '1',  10);
  const limit  = parseInt(req.query.limit || '20', 10);
  const status = req.query.status || undefined;
  const search = req.query.search || undefined;

  const { rows, total } = await platformService.listTenants({ status, search, page, limit });
  return response.paginated(res, rows, { total, page, limit });
}

async function createTenant(req, res) {
  const result = await platformService.createTenant(req.body);

  if (!result.success) {
    return response.conflict(res, 'A tenant with this slug already exists');
  }

  auditLog({
    req,
    action:     AUDIT_ACTION.TENANT_CREATED,
    targetType: 'tenant',
    targetId:   result.tenantId,
    changes:    { name: result.name, slug: result.slug, subscriptionPlan: result.subscriptionPlan },
  });

  return response.created(res, { tenantId: result.tenantId });
}

async function provisionTenantPackage(req, res) {
  const result = await provisionTenant(req.body, req.user.userId);

  if (!result.success) {
    if (result.reason === 'SLUG_TAKEN') {
      return response.conflict(res, 'A tenant with this slug already exists');
    }
    if (result.reason === 'EMAIL_TAKEN') {
      return response.conflict(res, 'A user with this email already exists');
    }
    return response.conflict(res, 'The tenant setup conflicts with existing records');
  }

  auditLog({
    req,
    action: AUDIT_ACTION.TENANT_PROVISIONED,
    targetType: 'tenant',
    targetId: result.tenantId,
    changes: {
      ownerCreated: Boolean(result.ownerId),
      branchCreated: Boolean(result.branchId),
      paymentAccountCreated: Boolean(result.paymentAccountId),
    },
  });

  return response.created(res, {
    tenantId: result.tenantId,
    ownerId: result.ownerId,
    branchId: result.branchId,
    paymentAccountId: result.paymentAccountId,
  });
}

async function getTenant(req, res) {
  const result = await platformService.getTenantById(req.params.tenantId);

  if (!result.success) {
    return response.notFound(res, 'Tenant not found');
  }

  // Return the complete tenant management package (tenant, owner, branches, users, metrics, paymentAccounts).
  // Returning only result.tenant would discard all related management data and cause the
  // View/Edit Tenant screens to appear empty for Owner, Branches and Payment Infrastructure.
  return response.success(res, result);
}

async function updateTenant(req, res) {
  const result = await platformService.updateTenant(req.params.tenantId, req.body, req.user.userId);

  if (!result.success) {
    if (result.reason === 'SLUG_TAKEN') {
      return response.conflict(res, 'A tenant with this slug already exists');
    }
    return response.notFound(res, 'Tenant not found');
  }

  auditLog({
    req,
    action: AUDIT_ACTION.TENANT_UPDATED,
    targetType: 'tenant',
    targetId: req.params.tenantId,
    changes: result.fields,
  });

  return response.success(res, result);
}

async function getTenantCommunications(req, res) {
  const result = await platformCommunications.getTenantCommunications(req.params.tenantId);
  if (!result.success) return response.notFound(res, 'Tenant not found');
  return response.success(res, result.data);
}

async function saveTenantEmail(req, res) {
  const result = await platformCommunications.saveTenantEmail(
    req.params.tenantId,
    req.body,
    req.user.userId,
  );
  if (!result.success) {
    if (result.reason === 'EMAIL_PASSWORD_REQUIRED') {
      return response.badRequest(res, 'SMTP password is required the first time email is configured');
    }
    return response.notFound(res, 'Tenant not found');
  }
  auditLog({ req, ...result.audit });
  return response.success(res, result.data);
}

async function saveTenantWhatsapp(req, res) {
  const result = await platformCommunications.saveTenantWhatsapp(
    req.params.tenantId,
    req.body,
    req.user.userId,
  );
  if (!result.success) {
    if (result.reason === 'WHATSAPP_TOKEN_REQUIRED') {
      return response.badRequest(res, 'Access token is required the first time WhatsApp is configured');
    }
    if (result.reason === 'WHATSAPP_NUMBER_TAKEN') {
      return response.conflict(res, 'That WhatsApp phone number ID is already linked to another tenant');
    }
    return response.notFound(res, 'Tenant not found');
  }
  auditLog({ req, ...result.audit });
  return response.success(res, result.data);
}

async function updateTenantStatus(req, res) {
  const { tenantId } = req.params;

  const result = await platformService.updateTenantStatus(tenantId, req.body);

  if (!result.success) {
    return response.notFound(res, 'Tenant not found');
  }

  auditLog({
    req,
    action:     AUDIT_ACTION[result.auditActionKey],
    targetType: 'tenant',
    targetId:   tenantId,
    changes:    { status: result.status, reason: result.reasonNote, previousStatus: result.previousStatus },
  });

  return response.success(res, { tenantId, status: result.status });
}

async function getStoreHealth(req, res) {
  const health = await platformService.getStoreHealth();
  return response.success(res, health);
}

async function getStoreCollection(req, res) {
  const { collection } = req.params;
  const { tenantId, page, limit } = req.query;

  const result = await platformService.getStoreCollection(collection, { tenantId, page, limit });

  if (!result.success) {
    return response.badRequest(res, `Collection '${collection}' is not accessible`);
  }

  return response.success(res, result.data, { meta: result.meta });
}

async function getDetailedHealth(req, res) {
  const health = await platformService.getDetailedHealth();
  return response.success(res, health);
}


async function listApiClients(req, res) {
  const result = await platformService.listApiClients(req.query);
  return response.paginated(res, result.rows, result.meta);
}

async function getApiClient(req, res) {
  const client = await platformService.getApiClient(req.params.clientId);
  if (!client) return response.notFound(res, 'API client not found');
  return response.success(res, client);
}

async function createApiClient(req, res) {
  const result = await platformService.createApiClient(req.body, req.user.userId);
  if (!result.success) {
    if (result.reason === 'TENANT_NOT_FOUND') return response.notFound(res, 'Tenant not found');
    return response.badRequest(res, 'Tenant and client name are required');
  }
  auditLog({ req, action: AUDIT_ACTION.API_CLIENT_CREATED, targetType: 'api_client', targetId: result.clientId, changes: { tenantId: req.body.tenantId, name: req.body.name } });
  return response.created(res, result);
}

async function updateApiClient(req, res) {
  const result = await platformService.updateApiClient(req.params.clientId, req.body);
  if (!result.success) return response.notFound(res, 'API client not found');
  auditLog({ req, action: AUDIT_ACTION.API_CLIENT_UPDATED, targetType: 'api_client', targetId: req.params.clientId, changes: req.body });
  return response.success(res, result.client);
}

async function listApiScopes(req, res) {
  return response.success(res, platformService.listApiScopes());
}

async function listApiClientActivity(req, res) {
  const page = Number(req.query.page || 1);
  const limit = Number(req.query.limit || 25);
  const result = await platformService.listApiClientActivity({
    page,
    limit,
    search: req.query.search,
    clientId: req.query.clientId,
    tenantId: req.query.tenantId,
    outcome: req.query.outcome,
    statusCode: req.query.statusCode,
    dateFrom: req.query.dateFrom,
    dateTo: req.query.dateTo,
  });
  return response.paginated(res, result.rows, { total: result.total, page, limit });
}

async function revokeApiClient(req, res) {
  const result = await platformService.revokeApiClient(req.params.clientId);
  if (!result.success) return response.notFound(res, 'API client not found');
  auditLog({ req, action: AUDIT_ACTION.API_CLIENT_REVOKED, targetType: 'api_client', targetId: req.params.clientId, changes: { isActive: false } });
  return response.success(res, { clientId: req.params.clientId, isActive: false });
}

async function postPlatformNotice(req, res) {
  const notificationService = require('../notifications/notification.service');
  const result = await notificationService.composeInbox({
    ctxTenantId: req.body.tenantId || null,
    ctxUserId: req.user.userId,
    ctxRole: req.user.role,
    ctxBody: { ...req.body, audience: 'platform' },
  });
  if (!result.success) return response.forbidden(res, 'Could not send the notice');
  return response.created(res, result.data);
}

async function listPlatformNotices(req, res) {
  const notificationService = require('../notifications/notification.service');
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(9, Math.max(1, Number(req.query.limit) || 9));
  const result = await notificationService.listPlatformNotices({ page, limit });
  return response.paginated(res, result.data, result.meta);
}

module.exports = {
  getPlatformSettings,
  updatePlatformSettings,
  listSystemUsers,
  listAuditLogs,
  listUserOptions,
  getSystemUser,
  createSystemUser,
  updateSystemUser,
  resetSystemUserPassword,
  listTenants,
  provisionTenantPackage,
  createTenant,
  getTenant,
  getTenantCommunications,
  saveTenantEmail,
  saveTenantWhatsapp,
  updateTenant,
  updateTenantStatus,
  getStoreHealth,
  getStoreCollection,
  getDetailedHealth,
  listApiClients,
  getApiClient,
  createApiClient,
  updateApiClient,
  revokeApiClient,
  listApiScopes,
  listApiClientActivity,
  postPlatformNotice,
  listPlatformNotices,
};
