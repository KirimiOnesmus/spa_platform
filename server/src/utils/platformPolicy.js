'use strict';

const db       = require('../config/database');
const { LIMITS } = require('../config/constants');
const logger   = require('../utils/logger');

// Login runs on the hot path, so platform settings are cached briefly rather than
// read per attempt. An admin change takes effect within one TTL window.
const CACHE_TTL_MS = 60_000;

const cache = new Map();

async function readNumericSetting(key, fallback, { min, max }) {
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  let value = fallback;

  try {
    const row = await db.queryOne(
      'SELECT setting_value FROM platform_settings WHERE setting_key = ?',
      [key],
    );
    const parsed = Number.parseInt(row?.setting_value, 10);
    if (Number.isInteger(parsed) && parsed >= min && parsed <= max) {
      value = parsed;
    }
  } catch (err) {
    // A settings lookup failure must never block authentication.
    logger.warn({ err, key }, 'Falling back to built-in default for platform setting');
  }

  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
  return value;
}

function getMaxLoginAttempts() {
  return readNumericSetting('security.max_login_attempts', LIMITS.MAX_LOGIN_ATTEMPTS, {
    min: 3,
    max: 20,
  });
}

function clearPolicyCache() {
  cache.clear();
}

module.exports = { getMaxLoginAttempts, clearPolicyCache };
