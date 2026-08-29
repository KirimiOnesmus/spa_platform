'use strict';

const jwt        = require('jsonwebtoken');
const env        = require('../config/env');
const { generateToken, hashToken } = require('./crypto');
const logger     = require('./logger');

function issueAccessToken(user) {
  const jti = generateToken(16); // 32 hex chars — unique per token

  return jwt.sign(
    {
      sub:      user.userId,
      role:     user.role,
      tenantId: user.tenantId ?? null,
      jti,
      mfaVerified: user.mfaVerified === true,
    },
    env.jwt.privateKey,
    {
      algorithm: 'RS256',
      expiresIn: env.jwt.accessTokenExpiry,
      issuer:    env.jwt.issuer,
      audience:  env.jwt.audience,
    },
  );
}


function verifyAccessToken(token) {
  try {
    return jwt.verify(token, env.jwt.publicKey, {
      algorithms: ['RS256'],
      issuer:     env.jwt.issuer,
      audience:   env.jwt.audience,
    });
  } catch (err) {
    // Log only at debug — invalid tokens are common (expired, tampered)
    logger.debug({ err: err.message }, 'JWT verification failed');
    return null;
  }
}


function generateRefreshToken() {
  const rawToken  = generateToken(32); // 64 hex chars
  const tokenHash = hashToken(rawToken);
  return { rawToken, tokenHash };
}


function refreshTokenExpiresAt() {
  const config = env.jwt.refreshTokenExpiry; // e.g. "7d"
  const unit   = config.slice(-1);
  const value  = parseInt(config.slice(0, -1), 10);

  const ms = {
    s: 1000,
    m: 60_000,
    h: 3_600_000,
    d: 86_400_000,
  }[unit];

  if (!ms) throw new Error(`Unknown refresh token expiry unit: ${unit}`);

  return new Date(Date.now() + value * ms);
}

module.exports = {
  issueAccessToken,
  verifyAccessToken,
  generateRefreshToken,
  refreshTokenExpiresAt,
};
