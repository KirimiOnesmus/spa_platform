'use strict';

const db             = require('../config/database');
const { generateId } = require('../utils/crypto');
const { QR_TOKEN_PURPOSE } = require('../config/constants');

// Deliberately not mirrored to the secondary store: these rows are badge
// credentials and there is no read path that needs them outside the primary DB.

// Single query used by every scan. Joins straight through to the card and staff
// member so the scan path needs one round trip.
async function findActiveByTokenHash(tokenHash) {
  return db.queryOne(
    `SELECT q.qr_token_id, q.tenant_id, q.card_id, q.version, q.is_active,
            c.user_id, c.branch_id AS card_branch_id, c.status AS card_status,
            c.card_number,
            u.name AS staff_name, u.status AS staff_status, u.role AS staff_role
       FROM qr_tokens q
       JOIN staff_id_cards c ON c.card_id = q.card_id
       JOIN users u          ON u.user_id = c.user_id
      WHERE q.token_hash = ? AND q.purpose = ?`,
    [tokenHash, QR_TOKEN_PURPOSE.STAFF_ID],
  );
}

async function findActiveByCard(cardId, connection = null) {
  return db.queryOne(
    `SELECT qr_token_id, card_id, version, is_active, created_at
       FROM qr_tokens
      WHERE card_id = ? AND is_active = 1`,
    [cardId],
    connection,
  );
}

async function deactivateForCard(cardId, connection = null) {
  await db.query(
    `UPDATE qr_tokens SET is_active = 0, rotated_at = NOW()
      WHERE card_id = ? AND is_active = 1`,
    [cardId],
    connection,
  );
}

async function create({ tenantId, cardId, tokenHash, version, issuedBy }, connection = null) {
  const qrTokenId = generateId();

  await db.query(
    `INSERT INTO qr_tokens
       (qr_token_id, tenant_id, card_id, token_hash, purpose, version, is_active, issued_by)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
    [qrTokenId, tenantId, cardId, tokenHash, QR_TOKEN_PURPOSE.STAFF_ID, version, issuedBy ?? null],
    connection,
  );

  return qrTokenId;
}

// Replaces the active token for a card in one transaction so a card is never left
// without a usable badge.
async function rotate({ tenantId, cardId, tokenHash, issuedBy }, connection = null) {
  const current = await findActiveByCard(cardId, connection);
  const nextVersion = (current?.version ?? 0) + 1;

  await deactivateForCard(cardId, connection);
  const qrTokenId = await create(
    { tenantId, cardId, tokenHash, version: nextVersion, issuedBy },
    connection,
  );

  return { qrTokenId, version: nextVersion };
}

module.exports = {
  findActiveByTokenHash,
  findActiveByCard,
  deactivateForCard,
  create,
  rotate,
};
