'use strict';


require('dotenv').config();

const { Worker, MetricsTime } = require('bullmq');
const db       = require('../src/config/database');
const { dispatch } = require('../src/utils/notificationService');
const { QUEUES } = require('../src/config/notifications');
const logger   = require('../src/utils/logger');

const BACKOFF_DELAYS_MS = [0, 30_000, 300_000, 1_800_000, 7_200_000];
const MAX_RETRIES       = 5;

const connection = {
  host:     process.env.REDIS_HOST     || '127.0.0.1',
  port:     parseInt(process.env.REDIS_PORT, 10) || 6379,
  password: process.env.REDIS_PASSWORD || undefined,
};

const worker = new Worker(
  QUEUES.NOTIFICATIONS,
  async (job) => {
    const { notificationId } = job.data;

    if (!notificationId) {
      throw new Error('Job missing notificationId');
    }


    const notification = await db.queryOne(
      `SELECT notification_id, tenant_id, recipient_type, recipient_id,
              channel, template_key, payload, status, retry_count
         FROM notifications
        WHERE notification_id = ?`,
      [notificationId],
    );

    if (!notification) {
      logger.warn({ notificationId }, 'Notification record not found — skipping');
      return;
    }

    if (notification.status === 'sent') {
      logger.debug({ notificationId }, 'Notification already sent — skipping duplicate');
      return;
    }

    if (notification.status === 'cancelled') {
      logger.debug({ notificationId }, 'Notification cancelled — skipping');
      return;
    }

    await dispatch(notification);
  },
  {
    connection,
    concurrency: 20,
    settings: {
      backoffStrategy: (attemptsMade) => {
        const delay = BACKOFF_DELAYS_MS[Math.min(attemptsMade, BACKOFF_DELAYS_MS.length - 1)];
        logger.warn({ attempt: attemptsMade, nextRetryMs: delay }, 'Notification retry scheduled');
        return delay;
      },
    },
    metrics: {
      maxDataPoints: MetricsTime.ONE_WEEK,
    },
  },
);

worker.on('completed', (job) => {
  logger.debug({ jobId: job.id }, 'Notification job completed');
});

worker.on('failed', async (job, err) => {
  const attempts = job?.attemptsMade ?? 0;

  if (attempts >= MAX_RETRIES) {
    logger.error(
      { jobId: job?.id, notificationId: job?.data?.notificationId, err },
      'Notification permanently failed after max retries',
    );
    // notification row is already marked failed by dispatch()
  } else {
    logger.warn({ jobId: job?.id, attempts, err: err.message }, 'Notification job will retry');
  }
});

worker.on('error', (err) => {
  logger.error({ err }, 'Notification worker error');
});

async function shutdown(signal) {
  logger.info(`Notification worker received ${signal} — shutting down`);
  await worker.close();
  await db.closePool();
  logger.info('Notification worker stopped');
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT',  () => shutdown('SIGINT'));

logger.info({ queue: QUEUES.NOTIFICATIONS }, 'Notification worker started');
