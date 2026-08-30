'use strict';

const { Queue } = require('bullmq');
const logger    = require('./logger');

const QUEUE_NAME = 'card-images';

let queue = null;

function getQueue() {
  if (queue) return queue;

  const connection = {
    host:     process.env.REDIS_HOST     || '127.0.0.1',
    port:     parseInt(process.env.REDIS_PORT, 10) || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
  };

  queue = new Queue(QUEUE_NAME, {
    connection,
    defaultJobOptions: {
      attempts: 3,
      backoff:  { type: 'exponential', delay: 2000 },
      removeOnComplete: { count: 200 },
      removeOnFail:     { count: 100 },
    },
  });

  queue.on('error', (err) => {
    logger.error({ err }, 'Card image queue error');
  });

  return queue;
}

// Fire-and-forget: issuing a card must not wait on image rendering.
function enqueueCardImage(payload) {
  getQueue()
    .add('render', payload)
    .catch((err) => {
      logger.error({ err, cardId: payload?.cardId }, 'Failed to enqueue card image job');
    });
}

async function closeQueue() {
  if (queue) {
    await queue.close();
    queue = null;
  }
}

module.exports = { QUEUE_NAME, enqueueCardImage, closeQueue };
