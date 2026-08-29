'use strict';

const { Queue }      = require('bullmq');
const { STORE_SYNC } = require('../config/constants');
const logger          = require('../utils/logger');

let queue = null;

function getQueue() {
  if (queue) return queue;

  const connection = {
    host:     process.env.REDIS_HOST     || '127.0.0.1',
    port:     parseInt(process.env.REDIS_PORT, 10) || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
  };

  queue = new Queue(STORE_SYNC.QUEUE_NAME, {
    connection,
    defaultJobOptions: {
      attempts:    STORE_SYNC.MAX_RETRIES,
      backoff:     { type: 'custom' },
      removeOnComplete: { count: 1000 },  // Keep last 1000 completed for monitoring
      removeOnFail:     { count: 500 },   // Keep last 500 failed for diagnosis
    },
  });

  queue.on('error', (err) => {
    logger.error({ err }, 'Store sync queue error');
  });

  return queue;
}


function enqueueWrite({ collection, operation, payload, primaryKey, tenantId = null }) {
  const q = getQueue();


  q.add(
    `${collection}:${operation.toLowerCase()}`,
    { collection, operation, payload, primaryKey, tenantId },
  ).catch((err) => {

    logger.error(
      { err, collection, operation, primaryKey },
      'Failed to enqueue store sync job — secondary store may lag',
    );
  });
}


async function closeQueue() {
  if (queue) {
    await queue.close();
    queue = null;
  }
}

module.exports = { enqueueWrite, closeQueue };
