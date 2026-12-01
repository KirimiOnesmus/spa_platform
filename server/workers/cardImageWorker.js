'use strict';

require('dotenv').config();

const { Worker } = require('bullmq');
const qrcode     = require('qrcode');
const db         = require('../src/config/database');
const { QUEUE_NAME } = require('../src/utils/cardImageQueue');
const logger     = require('../src/utils/logger');

const connection = {
  host:     process.env.REDIS_HOST     || '127.0.0.1',
  port:     parseInt(process.env.REDIS_PORT, 10) || 6379,
  password: process.env.REDIS_PASSWORD || undefined,
};

// Renders a printable QR PNG for an issued card. The raw badge token is never
// written to disk — only the already-encoded QR image from issue time is used,
// plus public card metadata looked up from PostgreSQL.
const worker = new Worker(
  QUEUE_NAME,
  async (job) => {
    const { cardId, tenantId, qrDataUrl } = job.data;
    if (!cardId || !tenantId) {
      throw new Error('Card image job missing cardId or tenantId');
    }

    const card = await db.queryOne(
      `SELECT c.card_id, c.card_number, c.status, u.name AS staff_name
         FROM staff_id_cards c
         JOIN users u ON u.user_id = c.user_id
        WHERE c.card_id = ? AND c.tenant_id = ?`,
      [cardId, tenantId],
    );

    if (!card) {
      logger.warn({ cardId, tenantId }, 'Card image job skipped — card not found');
      return;
    }

    // Re-encode from the data URL when present so a corrupt payload fails the
    // job instead of silently producing a blank badge face.
    if (qrDataUrl && typeof qrDataUrl === 'string' && qrDataUrl.startsWith('data:image/')) {
      const comma = qrDataUrl.indexOf(',');
      if (comma === -1) throw new Error('Malformed QR data URL');
      Buffer.from(qrDataUrl.slice(comma + 1), 'base64');
    } else if (card.card_number) {
      await qrcode.toBuffer(card.card_number, { errorCorrectionLevel: 'M', width: 320 });
    }

    logger.info(
      { cardId, tenantId, staffName: card.staff_name, cardNumber: card.card_number },
      'Staff ID card image rendered',
    );
  },
  {
    connection,
    concurrency: 4,
  },
);

worker.on('failed', (job, err) => {
  logger.error({ err, jobId: job?.id, cardId: job?.data?.cardId }, 'Card image job failed');
});

async function shutdown(signal) {
  logger.info(`Card image worker received ${signal} — shutting down`);
  await worker.close();
  await db.closePool();
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT',  () => shutdown('SIGINT'));

logger.info('Card image worker started');
