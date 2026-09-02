'use strict';

const db               = require('../config/database');
const { enqueueWrite } = require('./dualWrite');
const { generateId }   = require('./crypto');
const { renderTemplate } = require('./templateEngine');
const { sendSms }        = require('./smsProvider');
const { sendEmail }      = require('./emailProvider');
const whatsappProvider   = require('./whatsappProvider');
const tenantSettingRepo  = require('../repositories/tenantSetting.repository');
const { decrypt }        = require('./crypto');
const { CHANNELS, NOTIFICATION_STATUS, TEMPLATE_KEYS } = require('../config/notifications');
const logger             = require('./logger');
const { Queue }          = require('bullmq');
const { QUEUES }         = require('../config/notifications');

const notificationQueue = new Queue(QUEUES.NOTIFICATIONS, {
  connection: {
    host: process.env.REDIS_HOST || '127.0.0.1',
    port: parseInt(process.env.REDIS_PORT, 10) || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
  },
});



async function getTenantSmsCredentials(tenantId) {
  const setting = await db.queryOne(
    `SELECT setting_value FROM tenant_settings
      WHERE tenant_id = ? AND setting_key = 'sms_credentials'`,
    [tenantId],
  );

  if (!setting) return null;

  try {
    return JSON.parse(decrypt(setting.setting_value));
  } catch {
    logger.error({ tenantId }, 'Failed to decrypt SMS credentials');
    return null;
  }
}

async function getTenantEmailCredentials(tenantId) {
  const setting = await db.queryOne(
    `SELECT setting_value FROM tenant_settings
      WHERE tenant_id = ? AND setting_key = 'email_credentials'`,
    [tenantId],
  );

  if (!setting) return null;

  try {
    return JSON.parse(decrypt(setting.setting_value));
  } catch {
    logger.error({ tenantId }, 'Failed to decrypt email credentials');
    return null;
  }
}

function getPlatformEmailCredentials() {
  if (!process.env.PLATFORM_SMTP_HOST || !process.env.PLATFORM_SMTP_USER || !process.env.PLATFORM_SMTP_PASSWORD || !process.env.PLATFORM_SMTP_FROM_EMAIL) {
    return null;
  }

  return {
    host: process.env.PLATFORM_SMTP_HOST,
    port: parseInt(process.env.PLATFORM_SMTP_PORT, 10) || 587,
    secure: process.env.PLATFORM_SMTP_SECURE === 'true',
    user: process.env.PLATFORM_SMTP_USER,
    password: process.env.PLATFORM_SMTP_PASSWORD,
    fromName: process.env.PLATFORM_SMTP_FROM_NAME || 'SPA Platform',
    fromEmail: process.env.PLATFORM_SMTP_FROM_EMAIL,
  };
}


async function resolveRecipient(recipientType, recipientId) {
  if (recipientType === 'customer') {
    return db.queryOne(
      `SELECT ci.name, ci.phone, ci.email
         FROM tenant_customers tc
         JOIN customer_identities ci ON ci.customer_id = tc.customer_id
        WHERE tc.tenant_customer_id = ?`,
      [recipientId],
    );
  }

  if (recipientType === 'user') {
    return db.queryOne(
      'SELECT name, phone, email FROM users WHERE user_id = ?',
      [recipientId],
    );
  }

  return null;
}


async function dispatch(job) {
  const { notification_id, tenant_id, recipient_type, recipient_id,
          channel, template_key, payload } = job;

  const variables = typeof payload === 'string' ? JSON.parse(payload) : payload;

  const recipient = await resolveRecipient(recipient_type, recipient_id);
  if (!recipient) {
    await markFailed(notification_id, 'Recipient not found');
    return { success: false };
  }


  let rendered;
  try {
    rendered = await renderTemplate({
      tenantId:    tenant_id,
      templateKey: template_key,
      channel,
      variables:   { ...variables, recipient_name: recipient.name },
    });
  } catch (err) {
    if (channel === CHANNELS.WHATSAPP) {
      try {
        rendered = await renderTemplate({
          tenantId:    tenant_id,
          templateKey: template_key,
          channel:     CHANNELS.SMS,
          variables:   { ...variables, recipient_name: recipient.name },
        });
      } catch (inner) {
        await markFailed(notification_id, `Template error: ${inner.message}`);
        return { success: false };
      }
    } else {
      await markFailed(notification_id, `Template error: ${err.message}`);
      return { success: false };
    }
  }


  let result;

  if (channel === CHANNELS.SMS) {
    const credentials = await getTenantSmsCredentials(tenant_id);
    if (!credentials) {
      await markFailed(notification_id, 'SMS credentials not configured');
      return { success: false };
    }
    result = await sendSms({
      to:          recipient.phone,
      message:     rendered.body,
      credentials,
    });
  } else if (channel === CHANNELS.EMAIL) {
    const credentials = tenant_id
      ? await getTenantEmailCredentials(tenant_id)
      : getPlatformEmailCredentials();
    if (!credentials) {
      await markFailed(notification_id, 'Email credentials not configured');
      return { success: false };
    }
    result = await sendEmail({
      to:          recipient.email,
      subject:     rendered.subject ?? 'Notification',
      html:        rendered.body,
      credentials,
    });
  } else if (channel === CHANNELS.WHATSAPP) {
    const credentials = await getTenantWhatsappCredentials(tenant_id);
    if (!credentials) {
      await markFailed(notification_id, 'WhatsApp credentials not configured');
      return { success: false };
    }
    if (!recipient.phone) {
      await markFailed(notification_id, 'Recipient has no phone for WhatsApp');
      return { success: false };
    }
    result = await whatsappProvider.sendText({
      to: recipient.phone,
      body: rendered.body,
      credentials,
    });
  } else {
    await markFailed(notification_id, `Unsupported channel: ${channel}`);
    return { success: false };
  }


  if (result.success) {
    await markSent(notification_id);
    logger.info({ notification_id, channel, recipientType: recipient_type }, 'Notification sent');
  } else {
    await markFailed(notification_id, result.error);
    logger.warn({ notification_id, channel, error: result.error }, 'Notification failed');
  }

  return result;
}


async function markSent(notificationId) {
  await db.query(
    `UPDATE notifications SET status = 'sent', sent_at = NOW() WHERE notification_id = ?`,
    [notificationId],
  );
  enqueueWrite({ collection: 'notifications', operation: 'UPDATE',
    payload: { notification_id: notificationId, status: 'sent' }, primaryKey: notificationId, tenantId: null });
}

async function markFailed(notificationId, reason) {
  await db.query(
    `UPDATE notifications
        SET status = 'failed', failure_reason = ?, retry_count = retry_count + 1
      WHERE notification_id = ?`,
    [reason?.substring(0, 500) ?? 'Unknown error', notificationId],
  );
}


async function queueNotification({ tenantId, recipientType, recipientId,
                                   channel, templateKey, variables }) {
  const notificationId = generateId();

  await db.query(
    `INSERT INTO notifications
       (notification_id, tenant_id, recipient_type, recipient_id,
        channel, template_key, payload, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`,
    [notificationId, tenantId, recipientType, recipientId,
     channel, templateKey, JSON.stringify(variables)],
  );

  enqueueWrite({
    collection:  'notifications',
    operation:   'INSERT',
    payload:     { notification_id: notificationId, tenant_id: tenantId, channel, template_key: templateKey, status: 'pending' },
    primaryKey:  notificationId,
    tenantId,
  });

  await notificationQueue.add(
    'dispatch-notification',
    { notificationId },
    {
      jobId: notificationId,
      attempts: 5,
      backoff: { type: 'exponential', delay: 30000 },
      removeOnComplete: 1000,
      removeOnFail: 5000,
    },
  );

  return notificationId;
}


async function getTenantWhatsappCredentials(tenantId) {
  return whatsappProvider.getCredentials(tenantId);
}

async function resolveCustomerChannel(tenantId) {
  const enabled = await tenantSettingRepo.getValue(tenantId, 'whatsapp_enabled');
  if (enabled === '0') return CHANNELS.SMS;
  const credentials = await getTenantWhatsappCredentials(tenantId);
  return credentials ? CHANNELS.WHATSAPP : CHANNELS.SMS;
}

async function queueCustomerNotification({ tenantId, recipientId, templateKey, variables }) {
  const channel = await resolveCustomerChannel(tenantId);
  return queueNotification({
    tenantId,
    recipientType: 'customer',
    recipientId,
    channel,
    templateKey,
    variables,
  });
}

async function queueBatch(notifications) {
  return Promise.all(notifications.map(queueNotification));
}

module.exports = {
  dispatch,
  queueNotification,
  queueBatch,
  resolveRecipient,
  resolveCustomerChannel,
  queueCustomerNotification,
};
