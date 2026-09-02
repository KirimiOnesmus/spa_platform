'use strict';

const db = require('../../config/database');
const { generateId } = require('../../utils/crypto');
const { CONVERSATION_MODE, CONVERSATION_STATUS, AI_WORKFLOW_STATE } = require('../../config/constants');
const conversationRepo = require('../../repositories/conversation.repository');

async function request({ tenantId, conversationId, reason }) {
  const handoffId = generateId();
  await db.query(
    `INSERT INTO ai_handoffs
       (handoff_id, conversation_id, tenant_id, reason, status)
     VALUES (?, ?, ?, ?, 'pending')`,
    [handoffId, conversationId, tenantId, String(reason || 'requested').slice(0, 255)],
  );
  await conversationRepo.update(conversationId, tenantId, {
    mode: CONVERSATION_MODE.HUMAN_ACTIVE,
    status: CONVERSATION_STATUS.HANDOFF_REQUESTED,
    workflow_state: AI_WORKFLOW_STATE.HANDOFF,
  });
  return { handedOff: true, handoffId, reason: reason || 'requested' };
}

async function listRecent({ page = 1, limit = 40, status } = {}) {
  const offset = (page - 1) * limit;
  const conditions = [];
  const params = [];
  if (status) {
    conditions.push('h.status = ?');
    params.push(status);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT h.handoff_id, h.tenant_id, t.name AS tenant_name, h.conversation_id,
              h.reason, h.status, h.created_at, c.display_name, c.channel
         FROM ai_handoffs h
         JOIN tenants t ON t.tenant_id = h.tenant_id
         JOIN customer_conversations c ON c.conversation_id = h.conversation_id
         ${where}
        ORDER BY h.created_at DESC
        LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(
      `SELECT COUNT(*) AS total FROM ai_handoffs h ${where}`,
      params,
    ),
  ]);
  return { rows, total };
}

module.exports = { request, listRecent };
