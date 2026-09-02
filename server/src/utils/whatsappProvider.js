'use strict';

const crypto = require('crypto');
const https = require('https');
const env = require('../config/env');
const logger = require('./logger');
const { decrypt, safeCompare } = require('./crypto');
const tenantSettingRepo = require('../repositories/tenantSetting.repository');
const { whatsappDigits } = require('./conversationMath');

function envCredentials() {
  if (!env.whatsapp.phoneNumberId || !env.whatsapp.accessToken) return null;
  return {
    phoneNumberId: env.whatsapp.phoneNumberId,
    accessToken: env.whatsapp.accessToken,
    appSecret: env.whatsapp.appSecret || null,
    wabaId: env.whatsapp.wabaId || null,
    displayNumber: env.whatsapp.displayNumber || null,
  };
}

async function getCredentials(tenantId) {
  if (tenantId) {
    const encrypted = await tenantSettingRepo.getValue(tenantId, 'whatsapp_credentials');
    if (encrypted) {
      try {
        return JSON.parse(decrypt(encrypted));
      } catch {
        logger.error({ tenantId }, 'Failed to decrypt WhatsApp credentials');
      }
    }
  }
  return envCredentials();
}

async function findTenantIdByPhoneNumberId(phoneNumberId) {
  if (!phoneNumberId) return null;
  const fromSettings = await tenantSettingRepo.findTenantIdByKeyValue(
    'whatsapp_phone_number_id',
    String(phoneNumberId),
  );
  if (fromSettings) return fromSettings;
  if (
    env.whatsapp.phoneNumberId
    && String(phoneNumberId) === String(env.whatsapp.phoneNumberId)
    && env.whatsapp.tenantId
  ) {
    return env.whatsapp.tenantId;
  }
  return null;
}

function verifyMetaSignature(rawBody, header, appSecret) {
  if (!appSecret) return { ok: true, skipped: true };
  if (!header || !rawBody) return { ok: false, skipped: false };
  const expected = 'sha256=' + crypto
    .createHmac('sha256', appSecret)
    .update(rawBody)
    .digest('hex');
  return { ok: safeCompare(String(header), expected), skipped: false };
}

function sendText({ to, body, credentials }) {
  const digits = whatsappDigits(to);
  if (!digits) return Promise.resolve({ success: false, error: 'Invalid WhatsApp number' });
  if (!credentials?.accessToken || !credentials?.phoneNumberId) {
    return Promise.resolve({ success: false, error: 'WhatsApp credentials not configured' });
  }

  if (process.env.NODE_ENV !== 'production' && process.env.WHATSAPP_LIVE !== 'true') {
    logger.info(
      { to: digits, messagePreview: String(body).substring(0, 80) },
      '[WHATSAPP DEV] Message would be sent (not dispatched in development)',
    );
    return Promise.resolve({ success: true, messageId: `dev_wa_${Date.now()}`, dev: true });
  }

  const version = env.whatsapp.graphVersion;
  const payload = JSON.stringify({
    messaging_product: 'whatsapp',
    to: digits,
    type: 'text',
    text: { body: String(body).slice(0, 4096) },
  });

  return new Promise((resolve) => {
    const req = https.request(
      `https://graph.facebook.com/${version}/${credentials.phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${credentials.accessToken}`,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
        },
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => { data += chunk; });
        res.on('end', () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            let parsed = {};
            try { parsed = JSON.parse(data); } catch { /* ignore */ }
            resolve({ success: true, messageId: parsed.messages?.[0]?.id || null });
            return;
          }
          logger.warn({ statusCode: res.statusCode, data: data.substring(0, 300) }, 'WhatsApp send failed');
          resolve({ success: false, error: `WhatsApp API ${res.statusCode}` });
        });
      },
    );
    req.on('error', (err) => resolve({ success: false, error: err.message }));
    req.write(payload);
    req.end();
  });
}

module.exports = {
  getCredentials,
  findTenantIdByPhoneNumberId,
  verifyMetaSignature,
  sendText,
};
