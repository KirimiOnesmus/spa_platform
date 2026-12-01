'use strict';

const { Redis } = require('ioredis');
const env = require('./env');
const logger = require('../utils/logger');

let client = null;
let subscriberClient = null;

function buildConfig() {
  return {
    host: env.redis.host,
    port: env.redis.port,
    db: env.redis.db,
    ...(env.redis.password && { password: env.redis.password }),
    ...(env.redis.tls && { tls: { rejectUnauthorized: false } }),
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    lazyConnect: true,
    retryStrategy(times) {
      if (times > 10) {
        logger.error('Redis retry limit exceeded — giving up');
        return null;
      }
      const delay = Math.min(times * 200, 3000);
      logger.warn({ attempt: times, delayMs: delay }, 'Redis reconnecting');
      return delay;
    },
  };
}

function getClient() {
  if (client) return client;

  client = new Redis(buildConfig());

  client.on('connect', () => logger.info('Redis connected'));
  client.on('ready', () => logger.info('Redis ready'));
  client.on('error', (err) => logger.error({ err }, 'Redis error'));
  client.on('close', () => logger.warn('Redis connection closed'));
  client.on('reconnecting', () => logger.warn('Redis reconnecting'));

  return client;
}


function getSubscriberClient() {
  if (subscriberClient) return subscriberClient;

  subscriberClient = new Redis(buildConfig());

  subscriberClient.on('error', (err) =>
    logger.error({ err }, 'Redis subscriber error'),
  );

  return subscriberClient;
}

async function checkConnection() {
  const redis = getClient();

  if (redis.status === 'wait') {
    await redis.connect();
  }

  if (redis.status !== 'ready') {
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        cleanup();
        reject(new Error('Redis connection timeout'));
      }, 10000);

      const onReady = () => {
        cleanup();
        resolve();
      };

      const onError = (err) => {
        cleanup();
        reject(err);
      };

      function cleanup() {
        clearTimeout(timeout);
        redis.removeListener('ready', onReady);
        redis.removeListener('error', onError);
      }

      redis.once('ready', onReady);
      redis.once('error', onError);
    });
  }

  const pong = await redis.ping();

  if (pong !== 'PONG') {
    throw new Error('Redis ping failed');
  }

  logger.info('Redis connection verified');

  return true;
}

async function closeConnections() {
  if (client) {
    await client.quit();
    client = null;
    logger.info('Redis client closed');
  }
  if (subscriberClient) {
    await subscriberClient.quit();
    subscriberClient = null;
    logger.info('Redis subscriber client closed');
  }
}

module.exports = {
  getClient,
  getSubscriberClient,
  checkConnection,
  closeConnections,
};
