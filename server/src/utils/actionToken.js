'use strict';

const db               = require('../config/database');
const { generateToken, hashToken, generateId } = require('./crypto');
const { sanitizeActionToken } = require('./actionTokenFormat');
const logger           = require('./logger');


const TOKEN_EXPIRY_HOURS = {
  booking_view:   24 * 7,   // 7 days
  order_view:     24 * 7,   // 7 days
  package_view:   24 * 7,   // 7 days
  service_rating: 24,       // 24 hours after an appointment is completed
  product_rating: 24 * 7,   // inactive after first scan; this is a fallback expiry
  product_verify: 24 * 365, // 1 year
};

const SINGLE_USE_ACTIONS = new Set(['service_rating', 'product_rating']);


async function generateActionToken({
  tenantId, tenantCustomerId, actionType, referenceType, referenceId, expiresMinutes,
}) {
  const rawToken  = generateToken(32);
  const tokenHash = hashToken(rawToken);
  const tokenId   = generateId();
  const expiryHours = TOKEN_EXPIRY_HOURS[actionType] ?? 24 * 7;
  const expiresAt = expiresMinutes
    ? new Date(Date.now() + Number(expiresMinutes) * 60 * 1000)
    : new Date(Date.now() + expiryHours * 60 * 60 * 1000);

  await db.query(
    `INSERT INTO customer_action_tokens
       (token_id, tenant_id, tenant_customer_id, token_hash, action_type,
        reference_type, reference_id, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [tokenId, tenantId, tenantCustomerId, tokenHash, actionType, referenceType, referenceId, expiresAt],
  );

  return rawToken;
}


async function peekActionToken(rawToken, expectedAction) {
  try {
    const tokenHash = hashToken(sanitizeActionToken(rawToken));
    const token = await db.queryOne(
      `SELECT token_id, tenant_id, tenant_customer_id, action_type,
              reference_type, reference_id, expires_at, used_at
         FROM customer_action_tokens
        WHERE token_hash = ?`,
      [tokenHash],
    );

    if (!token) return null;
    if (expectedAction && token.action_type !== expectedAction) return null;
    if (new Date(token.expires_at) < new Date()) return null;
    if (SINGLE_USE_ACTIONS.has(token.action_type) && token.used_at) return null;
    return token;
  } catch (err) {
    logger.error({ err }, 'Token peek error');
    return null;
  }
}

async function consumeActionToken(tokenId) {
  await db.query(
    'UPDATE customer_action_tokens SET used_at = NOW() WHERE token_id = ? AND used_at IS NULL',
    [tokenId],
  );
}

async function validateActionToken(rawToken, expectedAction) {
  try {
    const tokenHash = hashToken(sanitizeActionToken(rawToken));

    const token = await db.queryOne(
      `SELECT token_id, tenant_id, tenant_customer_id, action_type,
              reference_type, reference_id, expires_at, used_at
         FROM customer_action_tokens
        WHERE token_hash = ?`,
      [tokenHash],
    );

    if (!token)                                             return null;
    if (token.action_type !== expectedAction)               return null;
    if (new Date(token.expires_at) < new Date())            return null;

    // Single-use tokens: reject if already used
    if (SINGLE_USE_ACTIONS.has(token.action_type) && token.used_at) return null;

    // Mark single-use tokens as consumed
    if (SINGLE_USE_ACTIONS.has(token.action_type)) {
      await db.query(
        'UPDATE customer_action_tokens SET used_at = NOW() WHERE token_id = ?',
        [token.token_id],
      );
    }

    return token;
  } catch (err) {
    logger.error({ err }, 'Token validation error');
    return null;
  }
}


async function revokeTokensForReference(referenceType, referenceId) {
  await db.query(
    `UPDATE customer_action_tokens
        SET used_at = NOW()
      WHERE reference_type = ? AND reference_id = ? AND used_at IS NULL`,
    [referenceType, referenceId],
  );
}

module.exports = {
  sanitizeActionToken,
  generateActionToken,
  validateActionToken,
  peekActionToken,
  consumeActionToken,
  revokeTokensForReference,
};
