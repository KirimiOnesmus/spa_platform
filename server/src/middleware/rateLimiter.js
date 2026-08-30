'use strict';

const { rateLimit }     = require('express-rate-limit');
const { RedisStore }    = require('rate-limit-redis');
const { getClient }     = require('../config/redis');
const { tooManyRequests } = require('../utils/response');
const env               = require('../config/env');
const { RATE_LIMIT_KEY, LIMITS } = require('../config/constants');



function makeStore(prefix) {
  return new RedisStore({
    sendCommand: (...args) => getClient().call(...args),
    prefix:      `rl:${prefix}:`,
  });
}

function makeHandler() {
  return (req, res) => tooManyRequests(res, 'Too many requests — please try again later');
}


const generalLimiter = rateLimit({
  windowMs:         env.rateLimit.windowMs,
  max:              env.rateLimit.maxRequests,
  standardHeaders:  true,
  legacyHeaders:    false,
  store:            makeStore(RATE_LIMIT_KEY.PUBLIC_API),
  handler:          makeHandler(),
  skip:             (req) => req.user?.role === 'system_admin', 
});


const authLimiter = rateLimit({
  windowMs:         env.rateLimit.authWindowMs,
  max:              env.rateLimit.authMaxRequests,
  standardHeaders:  true,
  legacyHeaders:    false,
  store:            makeStore(RATE_LIMIT_KEY.AUTH_LOGIN),
  handler:          makeHandler(),
  keyGenerator:     (req) => `${req.ip}:${req.body?.email || 'unknown'}`,
});


const adminLimiter = rateLimit({
  windowMs:        60_000,  // 1 minute
  max:             30,
  standardHeaders: true,
  legacyHeaders:   false,
  store:           makeStore(RATE_LIMIT_KEY.ADMIN_API),
  handler:         makeHandler(),
});


const passwordResetLimiter = rateLimit({
  windowMs:        3_600_000, // 1 hour
  max:             3,
  standardHeaders: true,
  legacyHeaders:   false,
  store:           makeStore(RATE_LIMIT_KEY.AUTH_PASSWORD_RESET),
  handler:         makeHandler(),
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
