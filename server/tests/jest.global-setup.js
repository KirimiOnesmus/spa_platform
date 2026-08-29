'use strict';

// Jest globalSetup — runs once, before any test suite starts.
// Clears leftover rate-limit counters from Redis so test runs are
// deterministic regardless of how recently the suite was last run
// (express-rate-limit windows can be up to 15+ minutes long, and
// without this, a rerun inside that window inherits the previous
// run's counts and everything gets 429'd).

const { getClient, closeConnections } = require('../src/config/redis');

module.exports = async function globalSetup() {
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