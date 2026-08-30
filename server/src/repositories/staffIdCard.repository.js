'use strict';

const db               = require('../config/database');
const { enqueueWrite } = require('../utils/dualWrite');
const { generateId }   = require('../utils/crypto');
const { ID_CARD_STATUS } = require('../config/constants');

const CARD_COLUMNS = `
  c.card_id, c.tenant_id, c.user_id, c.branch_id, c.card_number, c.status,
  c.issued_by, c.issued_at, c.deactivated_at, c.deactivated_reason,
  c.created_at, c.updated_at
`;

async function findById(cardId, tenantId) {
  return db.queryOne(
    `SELECT ${CARD_COLUMNS},
            u.name  AS staff_name,
            u.email AS staff_email,
            u.role  AS staff_role,
            b.name  AS branch_name
       FROM staff_id_cards c
       JOIN users u          ON u.user_id   = c.user_id
       LEFT JOIN branches b  ON b.branch_id = c.branch_id
      WHERE c.card_id = ? AND c.tenant_id = ?`,
    [cardId, tenantId],
  );
}

async function findActiveByUser(userId, tenantId, connection = null) {
  return db.queryOne(
    `SELECT ${CARD_COLUMNS}
       FROM staff_id_cards c
      WHERE c.user_id = ? AND c.tenant_id = ? AND c.status = ?`,
    [userId, tenantId, ID_CARD_STATUS.ACTIVE],
    connection,
  );
}

async function findByUser(userId, tenantId) {
  return db.query(
    `SELECT ${CARD_COLUMNS},
            b.name AS branch_name
       FROM staff_id_cards c
       LEFT JOIN branches b ON b.branch_id = c.branch_id
      WHERE c.user_id = ? AND c.tenant_id = ?
      ORDER BY c.issued_at DESC`,
    [userId, tenantId],
  );
}

async function findByTenant(tenantId, { branchId, status, userId, page = 1, limit = 20 } = {}) {
  const offset     = (page - 1) * limit;
  const conditions = ['c.tenant_id = ?'];
  const params     = [tenantId];

  if (branchId) { conditions.push('c.branch_id = ?'); params.push(branchId); }
  if (status)   { conditions.push('c.status = ?');    params.push(status); }
  if (userId)   { conditions.push('c.user_id = ?');   params.push(userId); }

  const where = `WHERE ${conditions.join(' AND ')}`;

  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT ${CARD_COLUMNS},
              u.name AS staff_name,
              u.role AS staff_role,
              b.name AS branch_name
         FROM staff_id_cards c
         JOIN users u         ON u.user_id   = c.user_id
         LEFT JOIN branches b ON b.branch_id = c.branch_id
         ${where}
        ORDER BY c.issued_at DESC
        LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*) AS total FROM staff_id_cards c ${where}`, params),
  ]);

  return { rows, total };
}

async function cardNumberExists(tenantId, cardNumber, connection = null) {
  const row = await db.queryOne(
    'SELECT card_id FROM staff_id_cards WHERE tenant_id = ? AND card_number = ?',
    [tenantId, cardNumber],
    connection,
  );
  return Boolean(row);
}

async function create({ tenantId, userId, branchId, cardNumber, issuedBy }, connection = null) {
  const cardId = generateId();
  const payload = {
    card_id:     cardId,
    tenant_id:   tenantId,
    user_id:     userId,
    branch_id:   branchId ?? null,
    card_number: cardNumber,
    status:      ID_CARD_STATUS.ACTIVE,
    issued_by:   issuedBy ?? null,
  };

  await db.query(
    `INSERT INTO staff_id_cards
       (card_id, tenant_id, user_id, branch_id, card_number, status, issued_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [payload.card_id, payload.tenant_id, payload.user_id, payload.branch_id,
     payload.card_number, payload.status, payload.issued_by],
    connection,
  );

  enqueueWrite({ collection: 'staff_id_cards', operation: 'INSERT', payload, primaryKey: cardId, tenantId });
  return cardId;
}

async function updateStatus(cardId, tenantId, { status, reason }, connection = null) {
  const result = await db.query(
    `UPDATE staff_id_cards
        SET status = ?,
            deactivated_at = CASE WHEN ? = 'active' THEN NULL ELSE NOW() END,
            deactivated_reason = ?
      WHERE card_id = ? AND tenant_id = ?`,
    [status, status, reason ?? null, cardId, tenantId],
    connection,
  );

  if (!result.affectedRows) return false;

  enqueueWrite({
    collection: 'staff_id_cards', operation: 'UPDATE',
    payload: { card_id: cardId, tenant_id: tenantId, status },
    primaryKey: cardId, tenantId,
  });
  return true;
}

module.exports = {
  findById,
  findActiveByUser,
  findByUser,
  findByTenant,
  cardNumberExists,
  create,
  updateStatus,
};
