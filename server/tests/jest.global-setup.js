'use strict';

// Jest globalSetup — runs once, before any test suite starts.
// Clears leftover rate-limit counters from Redis so test runs are
// deterministic regardless of how recently the suite was last run
// (express-rate-limit windows can be up to 15+ minutes long, and
// without this, a rerun inside that window inherits the previous
// run's counts and everything gets 429'd).

const { getClient, closeConnections } = require('../src/config/redis');
const env = require('../src/config/env');

module.exports = async function globalSetup() {
  if (env.node.env !== 'test' || !/test/i.test(env.postgres.database)) {
    throw new Error('Security tests require NODE_ENV=test and a PostgreSQL database name containing "test".');
  }
  if (env.redis.db === 0) {
    throw new Error('Security tests require a dedicated Redis logical database (set REDIS_DB to a non-zero index).');
  }

  const redis = getClient();
  await redis.connect();

  const pattern = 'rl:*';
  let cursor = '0';
  let deleted = 0;

  do {
    const [nextCursor, keys] = await redis.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
    cursor = nextCursor;
    if (keys.length) {
      await redis.del(...keys);
      deleted += keys.length;
    }
  } while (cursor !== '0');

  if (deleted > 0) {
    console.log(`[globalSetup] Cleared ${deleted} leftover rate-limit key(s) from Redis`);
  }

  await closeConnections();
};
