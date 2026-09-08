'use strict';

const env = require('../../config/env');
const { encrypt, decrypt } = require('../../utils/crypto');
const { AUDIT_ACTION } = require('../../config/constants');
const tenantRepo = require('../../repositories/tenant.repository');
const tenantSettingRepo = require('../../repositories/tenantSetting.repository');

function parseCredentials(encrypted) {
  if (!encrypted) return null;
  try {
    return JSON.parse(decrypt(encrypted));
  } catch {
    return null;
  }
}

function webhookUrl() {
  const base = (process.env.API_PUBLIC_URL || '').trim().replace(/\/$/, '');
  const path = '/api/v1/webhooks/whatsapp';
  return base ? `${base}${path}` : path;
}

async function getTenantCommunications(tenantId) {
  const tenant = await tenantRepo.findById(tenantId);
  if (!tenant) return { success: false, reason: 'NOT_FOUND' };

  const [
    emailEncrypted,
    whatsappEncrypted,
    phoneNumberId,
    whatsappEnabled,
  ] = await Promise.all([
    tenantSettingRepo.getValue(tenantId, 'email_credentials'),
    tenantSettingRepo.getValue(tenantId, 'whatsapp_credentials'),
    tenantSettingRepo.getValue(tenantId, 'whatsapp_phone_number_id'),
    tenantSettingRepo.getValue(tenantId, 'whatsapp_enabled'),
  ]);

  const email = parseCredentials(emailEncrypted);
  const whatsapp = parseCredentials(whatsappEncrypted);

  return {
    success: true,
    data: {
      email: {
        configured: Boolean(email?.host && email?.fromEmail),
        host: email?.host || '',
        port: email?.port ?? 587,
        secure: Boolean(email?.secure),
        user: email?.user || '',
        fromName: email?.fromName || tenant.name,
        fromEmail: email?.fromEmail || '',
      },
      whatsapp: {
        configured: Boolean(whatsapp?.phoneNumberId && whatsapp?.accessToken),
        enabled: whatsappEnabled !== '0' && Boolean(whatsapp?.accessToken),
        phoneNumberId: phoneNumberId || whatsapp?.phoneNumberId || '',
        wabaId: whatsapp?.wabaId || '',
        displayNumber: whatsapp?.displayNumber || '',
        webhookUrl: webhookUrl(),
        verifyTokenConfigured: Boolean(env.whatsapp.verifyToken),
      },
    },
  };
}

async function saveTenantEmail(tenantId, body, userId) {
  const tenant = await tenantRepo.findById(tenantId);
  if (!tenant) return { success: false, reason: 'NOT_FOUND' };

  const existing = parseCredentials(
    await tenantSettingRepo.getValue(tenantId, 'email_credentials'),
  );
  const password = body.password || existing?.password;
  if (!password) {
    return { success: false, reason: 'EMAIL_PASSWORD_REQUIRED' };
  }

  const credentials = {
    host: body.host,
    port: body.port ?? 587,
    secure: Boolean(body.secure),
    user: body.user,
    password,
    fromName: body.fromName,
    fromEmail: body.fromEmail,
  };

  await tenantSettingRepo.upsertValue(
    tenantId,
    'email_credentials',
    encrypt(JSON.stringify(credentials)),
    userId,
  );

  return {
    success: true,
    data: { configured: true, channel: 'email' },
    audit: {
      action: AUDIT_ACTION.CHANNEL_EMAIL_SAVED,
      targetType: 'tenant',
      targetId: tenantId,
      changes: { fromEmail: credentials.fromEmail, host: credentials.host },
    },
  };
}

async function saveTenantWhatsapp(tenantId, body, userId) {
  const tenant = await tenantRepo.findById(tenantId);
  if (!tenant) return { success: false, reason: 'NOT_FOUND' };

  const existing = parseCredentials(
    await tenantSettingRepo.getValue(tenantId, 'whatsapp_credentials'),
  );
  const accessToken = body.accessToken || existing?.accessToken;
  if (!accessToken) {
    return { success: false, reason: 'WHATSAPP_TOKEN_REQUIRED' };
  }

  const owner = await tenantSettingRepo.findTenantIdByKeyValue(
    'whatsapp_phone_number_id',
    String(body.phoneNumberId),
  );
  if (owner && owner !== tenantId) {
    return { success: false, reason: 'WHATSAPP_NUMBER_TAKEN' };
  }

  const credentials = {
    phoneNumberId: body.phoneNumberId,
    accessToken,
    appSecret: body.appSecret || existing?.appSecret || null,
    wabaId: body.wabaId || existing?.wabaId || null,
    displayNumber: body.displayNumber || existing?.displayNumber || null,
  };

  await tenantSettingRepo.upsertValue(
    tenantId,
    'whatsapp_credentials',
    encrypt(JSON.stringify(credentials)),
    userId,
  );
  await tenantSettingRepo.upsertValue(
    tenantId,
    'whatsapp_phone_number_id',
    body.phoneNumberId,
    userId,
  );
  await tenantSettingRepo.upsertValue(
    tenantId,
    'whatsapp_enabled',
    body.enabled === false ? '0' : '1',
    userId,
  );

  return {
    success: true,
    data: { configured: true, channel: 'whatsapp' },
    audit: {
      action: AUDIT_ACTION.CHANNEL_WHATSAPP_SAVED,
      targetType: 'tenant',
      targetId: tenantId,
      changes: { phoneNumberId: body.phoneNumberId, enabled: body.enabled !== false },
    },
  };
}

module.exports = {
  getTenantCommunications,
  saveTenantEmail,
  saveTenantWhatsapp,
};
