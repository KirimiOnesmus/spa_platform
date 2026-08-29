'use strict';

// One-off utility: clears rate-limit counters from Redis so a fresh
// `npm test` run isn't affected by leftover state from a previous run.
// Usage:  node scripts/flush-rate-limits.js

const { getClient, closeConnections } = require('../src/config/redis');

async function main() {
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

  console.log(`Deleted ${deleted} rate-limit key(s) matching "${pattern}"`);
  await closeConnections();
}

main().catch((err) => {
  console.error('Failed to flush rate-limit keys:', err);
  process.exit(1);
});