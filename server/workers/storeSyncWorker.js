'use strict';



require('dotenv').config();

const { Worker, MetricsTime } = require('bullmq');
const { STORE_SYNC }          = require('../src/config/constants');
const { proxyWrite }          = require('../src/config/storeClient');
const logger                  = require('../src/utils/logger');

const redis = {
  host:     process.env.REDIS_HOST     || '127.0.0.1',
  port:     parseInt(process.env.REDIS_PORT, 10) || 6379,
  password: process.env.REDIS_PASSWORD || undefined,
};


const BACKOFF_DELAYS_MS = [0, 5_000, 30_000, 120_000, 600_000];


const worker = new Worker(
  STORE_SYNC.QUEUE_NAME,

  async (job) => {
    const { collection, operation, payload, primaryKey, tenantId } = job.data;

    logger.debug(
      { jobId: job.id, collection, operation, attempt: job.attemptsMade },
      'Processing store sync job',
    );

    await proxyWrite({ collection, operation, payload, primaryKey });

    logger.debug(
      { jobId: job.id, collection, operation },
      'Store sync job completed',
    );
  },

  {
    connection: redis,
    concurrency: 10,

    settings: {
      backoffStrategy: (attemptsMade) => {
        const delay = BACKOFF_DELAYS_MS[Math.min(attemptsMade, BACKOFF_DELAYS_MS.length - 1)];
        logger.warn(
          { attempt: attemptsMade, nextRetryMs: delay },
          'Store sync job retrying',
        );
        return delay;
      },
    },

    metrics: {
      maxDataPoints: MetricsTime.ONE_WEEK,
    },
  },
);


worker.on('completed', (job) => {
  logger.debug({ jobId: job.id }, 'Store sync completed');
});

worker.on('failed', async (job, err) => {
  const attempts = job?.attemptsMade ?? 0;

  if (attempts >= STORE_SYNC.DEAD_LETTER_AFTER) {

    logger.error(
      {
        jobId:      job?.id,
        collection: job?.data?.collection,
        operation:  job?.data?.operation,
        tenantId:   job?.data?.tenantId,
        attempts,
        err,
      },
      'Store sync job moved to dead-letter — manual intervention required',
    );

  
    try {
      const db            = require('../src/config/database');
      const { v4: uuidv4 } = require('uuid');
      const { AUDIT_ACTION } = require('../src/config/constants');

      await db.query(
        `INSERT INTO audit_logs
          (audit_id, action, target_type, target_id, changes, status, failure_reason, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, NOW())`,
        [
          uuidv4(),
          AUDIT_ACTION.STORE_SYNC_DEAD_LETTER,
          'store_sync_job',
          job?.id ?? 'unknown',
          JSON.stringify({
            collection: job?.data?.collection,
            operation:  job?.data?.operation,
            tenantId:   job?.data?.tenantId,
            attempts,
            error:      err?.message,
          }),
          'failure',
          err?.message,
        ],
      );
    } catch (auditErr) {
      logger.error({ auditErr }, 'Failed to write dead-letter audit log');
    }
  } else {
    logger.warn(
      { jobId: job?.id, attempts, err },
      'Store sync job failed — will retry',
    );
  }
});

worker.on('error', (err) => {
  logger.error({ err }, 'Store sync worker error');
});

async function shutdown(signal) {
  logger.info(`Store sync worker received ${signal} — shutting down gracefully`);
  await worker.close();
  logger.info('Store sync worker stopped');
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT',  () => shutdown('SIGINT'));

logger.info({ queue: STORE_SYNC.QUEUE_NAME }, 'Store sync worker started');
