'use strict';

const { encrypt }              = require('../../utils/crypto');
const { extractVariables }     = require('../../utils/templateEngine');
const db       = require('../../config/database');
const { generateId } = require('../../utils/crypto');
const { enqueueWrite } = require('../../utils/dualWrite');

function hasBranchAccess(branchId, userBranches) {
  return userBranches === null || userBranches.includes(branchId);
}

async function listHistory(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { channel, status, recipientType, page, limit } = ctxQuery;
  const offset     = (page - 1) * limit;
  const conditions = ['n.tenant_id = ?'];
  const params     = [ctxTenantId];

  if (channel)       { conditions.push('n.channel        = ?'); params.push(channel); }
  if (status)        { conditions.push('n.status         = ?'); params.push(status); }
  if (recipientType) { conditions.push('n.recipient_type = ?'); params.push(recipientType); }

  const where = `WHERE ${conditions.join(' AND ')}`;

  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT n.notification_id, n.recipient_type, n.channel, n.template_key,
              n.status, n.sent_at, n.failure_reason, n.retry_count, n.created_at
         FROM notifications n
         ${where}
        ORDER BY n.created_at DESC
        LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*) AS total FROM notifications n ${where}`, params),
  ]);

  return { success: true, data: rows, meta: { total, page, limit } };
}

async function listTemplates(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const templates = await db.query(
    `SELECT template_id, template_key, channel, language, subject,
            is_active, is_system, updated_at
       FROM notification_templates
      WHERE tenant_id = ? OR tenant_id IS NULL
      ORDER BY template_key ASC, channel ASC`,
    [ctxTenantId],
  );
  return { success: true, data: templates };
}

async function getTemplate(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const template = await db.queryOne(
    `SELECT * FROM notification_templates
      WHERE template_id = ?
        AND (tenant_id = ? OR tenant_id IS NULL)`,
    [ctxParams.templateId, ctxTenantId],
  );
  if (!template) return { success: false, reason: 'NOTIFICATIONS_GETTEMPLATE_NOTFOUND_1' };

  const variables = extractVariables(template.body);
  return { success: true, data: { ...template, detectedVariables: variables } };
}

async function createTemplate(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { templateKey, channel, language, subject, body } = ctxBody;

  const existing = await db.queryOne(
    `SELECT template_id FROM notification_templates
      WHERE tenant_id = ? AND template_key = ? AND channel = ? AND language = ?`,
    [ctxTenantId, templateKey, channel, language],
  );
  if (existing) return { success: false, reason: 'NOTIFICATIONS_CREATETEMPLATE_CONFLICT_1' };

  const templateId = generateId();
  await db.query(
    `INSERT INTO notification_templates
       (template_id, tenant_id, template_key, channel, language, subject, body, is_system)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0)`,
    [templateId, ctxTenantId, templateKey, channel, language, subject ?? null, body],
  );

  enqueueWrite({ collection: 'notification_templates', operation: 'INSERT',
    payload: { template_id: templateId, tenant_id: ctxTenantId, template_key: templateKey, channel },
    primaryKey: templateId, ctxTenantId });

  return { success: true, data: { templateId } };
}

async function updateTemplate(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const { templateId } = ctxParams;

  const template = await db.queryOne(
    'SELECT template_id, is_system FROM notification_templates WHERE template_id = ? AND tenant_id = ?',
    [templateId, ctxTenantId],
  );
  if (!template) return { success: false, reason: 'NOTIFICATIONS_UPDATETEMPLATE_NOTFOUND_1' };
  if (template.is_system) return { success: false, reason: 'NOTIFICATIONS_UPDATETEMPLATE_FORBIDDEN_2' };

  const updates = [];
  const values  = [];
  if (ctxBody.subject  !== undefined) { updates.push('subject   = ?'); values.push(ctxBody.subject); }
  if (ctxBody.body     !== undefined) { updates.push('body      = ?'); values.push(ctxBody.body); }
  if (ctxBody.isActive !== undefined) { updates.push('is_active = ?'); values.push(ctxBody.isActive ? 1 : 0); }

  await db.query(
    `UPDATE notification_templates SET ${updates.join(', ')}, updated_at = NOW()
      WHERE template_id = ?`,
    [...values, templateId],
  );

  return { success: true, data: { templateId, updated: true } };
}

async function saveSmsCredentials(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const encrypted    = encrypt(JSON.stringify(ctxBody));

  await db.query(
    `INSERT INTO tenant_settings (setting_id, tenant_id, setting_key, setting_value, updated_by)
     VALUES (?, ?, 'sms_credentials', ?, ?)
     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)`,
    [generateId(), ctxTenantId, encrypted, ctxUserId],
  );

  return { success: true, data: { configured: true, channel: 'sms' } };
}

async function saveEmailCredentials(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const encrypted    = encrypt(JSON.stringify(ctxBody));

  await db.query(
    `INSERT INTO tenant_settings (setting_id, tenant_id, setting_key, setting_value, updated_by)
     VALUES (?, ?, 'email_credentials', ?, ?)
     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)`,
    [generateId(), ctxTenantId, encrypted, ctxUserId],
  );

  return { success: true, data: { configured: true, channel: 'email' } };
}

async function getCredentials(ctx) {
  const { ctxTenantId, ctxUserId, ctxUserBranches, ctxRole, ctxParams, ctxQuery, ctxBody } = ctx;

  const settings = await db.query(
    `SELECT setting_key, updated_by, updated_at
       FROM tenant_settings
      WHERE tenant_id   = ?
        AND setting_key IN ('sms_credentials','email_credentials')`,
    [ctxTenantId],
  );

  const configured = {};
  for (const s of settings) {
    const channel = s.setting_key.replace('_credentials', '');
    configured[channel] = { configured: true, updatedAt: s.updated_at };
  }

  return { success: true, data: {
    sms:   configured.sms   ?? { configured: false },
    email: configured.email ?? { configured: false },
  } };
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
};
