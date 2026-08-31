'use strict';

const { rateLimit }     = require('express-rate-limit');
const { RedisStore }    = require('rate-limit-redis');
const { getClient }     = require('../config/redis');
const { tooManyRequests } = require('../utils/response');
const env               = require('../config/env');
const { RATE_LIMIT_KEY, LIMITS, ROLES } = require('../config/constants');
const { verifyAccessToken } = require('../utils/token');
const db                = require('../config/database');

function makeStore(prefix) {
  return new RedisStore({
    sendCommand: (...args) => getClient().call(...args),
    prefix:      `rl:${prefix}:`,
  });
}

function makeHandler() {
  return (req, res) => tooManyRequests(res, 'Too many requests — please try again later');
}

function isSystemAdminFromToken(req) {
  if (req.user?.role === ROLES.SYSTEM_ADMIN) return true;
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return false;
  const decoded = verifyAccessToken(header.slice(7).trim());
  return decoded?.role === ROLES.SYSTEM_ADMIN;
}

async function isSystemAdminEmail(email) {
  if (!email || typeof email !== 'string') return false;
  try {
    const user = await db.queryOne(
      `SELECT role FROM users WHERE email = ? LIMIT 1`,
      [email.trim().toLowerCase()],
    );
    return user?.role === ROLES.SYSTEM_ADMIN;
  } catch {
    return false;
  }
}

async function skipForSystemAdmin(req) {
  if (req.method === 'OPTIONS') return true;
  if (isSystemAdminFromToken(req)) return true;
  return isSystemAdminEmail(req.body?.email);
}

const generalLimiter = rateLimit({
  windowMs:         env.rateLimit.windowMs,
  max:              env.rateLimit.maxRequests,
  standardHeaders:  true,
  legacyHeaders:    false,
  store:            makeStore(RATE_LIMIT_KEY.PUBLIC_API),
  handler:          makeHandler(),
  skip:             skipForSystemAdmin,
});


const authLimiter = rateLimit({
  windowMs:         env.rateLimit.authWindowMs,
  max:              env.rateLimit.authMaxRequests,
  standardHeaders:  true,
  legacyHeaders:    false,
  store:            makeStore(RATE_LIMIT_KEY.AUTH_LOGIN),
  handler:          makeHandler(),
  skip:             skipForSystemAdmin,
  keyGenerator:     (req) => `${req.ip}:${req.body?.email || 'unknown'}`,
});


const adminLimiter = rateLimit({
  windowMs:        60_000,
  max:             30,
  standardHeaders: true,
  legacyHeaders:   false,
  store:           makeStore(RATE_LIMIT_KEY.ADMIN_API),
  handler:         makeHandler(),
  skip:            skipForSystemAdmin,
});


const passwordResetLimiter = rateLimit({
  windowMs:        3_600_000,
  max:             3,
  standardHeaders: true,
  legacyHeaders:   false,
  store:           makeStore(RATE_LIMIT_KEY.AUTH_PASSWORD_RESET),
  handler:         makeHandler(),
  skip:            skipForSystemAdmin,
  keyGenerator:    (req) => `${req.ip}:${req.body?.email || 'unknown'}`,
});

// Keyed on the device, not the IP: a whole branch shares one NAT address, and a
// compromised badge reader should not be able to exhaust the allowance for others.
const scanLimiter = rateLimit({
  windowMs:        60_000,
  max:             LIMITS.ATTENDANCE_SCAN_PER_MINUTE,
  standardHeaders: true,
  legacyHeaders:   false,
  store:           makeStore(RATE_LIMIT_KEY.ATTENDANCE_SCAN),
  handler:         makeHandler(),
  keyGenerator:    (req) => req.device?.deviceId || req.headers['x-device-key'] || req.ip,
});

module.exports = {
  generalLimiter,
  authLimiter,
  adminLimiter,
  passwordResetLimiter,
  scanLimiter,
};
