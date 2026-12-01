'use strict';

const notificationService = require('./notification.service');
const response = require('../../utils/response');

const FAILURE = {
  NOTIFICATIONS_GETTEMPLATE_NOTFOUND_1: (r) => response.notFound(r.res, 'Template not found'),
  NOTIFICATIONS_CREATETEMPLATE_CONFLICT_1: (r) => response.conflict(r.res, 'A template for this key, channel and language already exists'),
  NOTIFICATIONS_UPDATETEMPLATE_NOTFOUND_1: (r) => response.notFound(r.res, 'Template not found'),
  NOTIFICATIONS_UPDATETEMPLATE_FORBIDDEN_2: (r) => response.forbidden(r.res, 'System templates cannot be modified. Create a tenant override instead.'),
  NOTIFICATIONS_INBOX_NOTFOUND: (r) => response.notFound(r.res, 'Inbox message not found'),
  INBOX_FORBIDDEN: (r) => response.forbidden(r.res, 'You cannot send this notice'),
  INBOX_BAD_RECIPIENT: (r) => response.badRequest(r.res, 'Select who should receive this message'),
};

function sendFailure(res, result) {
  const handler = FAILURE[result.reason];
  if (!handler) throw new Error(`Unknown service failure reason: ${result.reason}`);
  return handler({ res, ...result });
}

async function listHistory(req, res) {
  const result = await notificationService.listHistory({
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

async function listTemplates(req, res) {
  const result = await notificationService.listTemplates({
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

async function getTemplate(req, res) {
  const result = await notificationService.getTemplate({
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

async function createTemplate(req, res) {
  const result = await notificationService.createTemplate({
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

async function updateTemplate(req, res) {
  const result = await notificationService.updateTemplate({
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

async function saveSmsCredentials(req, res) {
  const result = await notificationService.saveSmsCredentials({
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

async function saveEmailCredentials(req, res) {
  const result = await notificationService.saveEmailCredentials({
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

async function getCredentials(req, res) {
  const result = await notificationService.getCredentials({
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

function inboxCtx(req) {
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

async function listInbox(req, res) {
  const result = await notificationService.listInbox(inboxCtx(req));
  if (!result.success) return sendFailure(res, result);
  return response.paginated(res, result.data, result.meta);
}

async function markInboxRead(req, res) {
  const result = await notificationService.markInboxRead(inboxCtx(req));
  if (!result.success) return sendFailure(res, result);
  return response.success(res, result.data);
}

async function composeInbox(req, res) {
  const result = await notificationService.composeInbox(inboxCtx(req));
  if (!result.success) return sendFailure(res, result);
  return response.created(res, result.data);
}

module.exports = {
  listHistory,
  listTemplates,
  getTemplate,
  createTemplate,
  updateTemplate,
  saveSmsCredentials,
  saveEmailCredentials,
  getCredentials,
  listInbox,
  markInboxRead,
  composeInbox,
};
