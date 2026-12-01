'use strict';

const nodemailer = require('nodemailer');
const { createHash } = require('crypto');
const logger     = require('../utils/logger');


const transportCache = new Map();

function getTransport(credentials) {
  // Credentials can be tenant-specific. Include the effective auth settings
  // in a one-way cache key so identical SMTP usernames with rotated/different
  // passwords never reuse another tenant's authenticated connection pool.
  const cacheKey = createHash('sha256').update(JSON.stringify([
    credentials.host,
    credentials.port ?? 587,
    credentials.secure ?? false,
    credentials.user,
    credentials.password,
  ])).digest('hex');
  if (transportCache.has(cacheKey)) return transportCache.get(cacheKey);

  const transport = nodemailer.createTransport({
    host:   credentials.host,
    port:   credentials.port   ?? 587,
    secure: credentials.secure ?? false,
    auth: {
      user: credentials.user,
      pass: credentials.password,
    },
    pool:           true,
    maxConnections: 5,
    maxMessages:    100,
    connectionTimeout: 10000,
    greetingTimeout:   5000,
  });

  transportCache.set(cacheKey, transport);
  return transport;
}


async function sendEmail({ to, subject, html, text, credentials }) {
  // Development mode — use Ethereal preview
  if (process.env.NODE_ENV !== 'production') {
    const testAccount = await nodemailer.createTestAccount();
    const devTransport = nodemailer.createTransport({
      host:   'smtp.ethereal.email',
      port:   587,
      secure: false,
      auth: { user: testAccount.user, pass: testAccount.pass },
    });

    try {
      const info = await devTransport.sendMail({
        from:    `"${credentials.fromName ?? 'SPA Platform'}" <${credentials.fromEmail ?? testAccount.user}>`,
        to,
        subject,
        html,
        text: text ?? stripHtml(html),
      });

      logger.info(
        { to, subject, preview: nodemailer.getTestMessageUrl(info) },
        '[EMAIL DEV] Email preview URL',
      );

      return { success: true, messageId: info.messageId, preview: nodemailer.getTestMessageUrl(info) };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  // Production
  try {
    const transport = getTransport(credentials);
    const info = await transport.sendMail({
      from:    `"${credentials.fromName}" <${credentials.fromEmail}>`,
      to,
      subject,
      html,
      text: text ?? stripHtml(html),
    });

    return { success: true, messageId: info.messageId };
  } catch (err) {
    logger.error({ err, to, subject }, 'Email send failed');
    return { success: false, error: err.message };
  }
}


function stripHtml(html) {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}


function closeTransports() {
  for (const transport of transportCache.values()) {
    transport.close();
  }
  transportCache.clear();
}

module.exports = { sendEmail, closeTransports };
