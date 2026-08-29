'use strict';

const https  = require('https');
const qs     = require('querystring');
const logger = require('../utils/logger');


const AT_API_BASE    = 'https://api.africastalking.com/version1/messaging';
const AT_SANDBOX     = 'https://api.sandbox.africastalking.com/version1/messaging';


async function sendSms({ to, message, credentials }) {
  const recipients = Array.isArray(to) ? to : [to];

  if (process.env.NODE_ENV !== 'production' && process.env.AT_SANDBOX !== 'true') {
    logger.info(
      { recipients, messagePreview: message.substring(0, 60) },
      '[SMS DEV] Message would be sent (not dispatched in development)',
    );
    return { success: true, messageId: `dev_${Date.now()}`, dev: true };
  }

  const endpoint = process.env.AT_SANDBOX === 'true' ? AT_SANDBOX : AT_API_BASE;

  const payload = qs.stringify({
    username: credentials.username,
    to:       recipients.join(','),
    message,
    ...(credentials.senderId && { from: credentials.senderId }),
  });

  return new Promise((resolve) => {
    const req = https.request(
      endpoint,
      {
        method:  'POST',
        headers: {
          'Content-Type':   'application/x-www-form-urlencoded',
          'Accept':         'application/json',
          'apiKey':         credentials.apiKey,
          'Content-Length': Buffer.byteLength(payload),
        },
        timeout: 10000,
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => { data += chunk; });
        res.on('end', () => {
          try {
            const parsed   = JSON.parse(data);
            const recipient = parsed?.SMSMessageData?.Recipients?.[0];
            const success   = recipient?.status === 'Success' ||
                              recipient?.statusCode === 101;

            if (success) {
              resolve({ success: true, messageId: recipient?.messageId });
            } else {
              logger.warn({ parsed, recipients }, 'SMS send failed');
              resolve({ success: false, error: recipient?.status ?? 'Unknown error' });
            }
          } catch {
            resolve({ success: false, error: 'Invalid API response' });
          }
        });
      },
    );

    req.on('error',   (err) => resolve({ success: false, error: err.message }));
    req.on('timeout', ()    => { req.destroy(); resolve({ success: false, error: 'Request timeout' }); });

    req.write(payload);
    req.end();
  });
}


async function sendBulkSms(messages) {
  let sent   = 0;
  let failed = 0;

  const BATCH_SIZE = 50;
  for (let i = 0; i < messages.length; i += BATCH_SIZE) {
    const batch = messages.slice(i, i + BATCH_SIZE);
    const results = await Promise.allSettled(batch.map(sendSms));

    for (const result of results) {
      if (result.status === 'fulfilled' && result.value.success) {
        sent++;
      } else {
        failed++;
      }
    }
  }

  return { sent, failed };
}

module.exports = { sendSms, sendBulkSms };
