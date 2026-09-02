'use strict';

const db = require('../config/database');
const { generateId } = require('../utils/crypto');
const { CONVERSATION_STATUS } = require('../config/constants');

async function findOpenByChannel(tenantId, channel, channelIdentifier) {
  return db.queryOne(
    `SELECT conversation_id, tenant_id, branch_id, tenant_customer_id, channel,
            channel_identifier, display_name, mode, current_intent, workflow_state,
            workflow_context, status, last_message_at, created_at
       FROM customer_conversations
      WHERE tenant_id = ? AND channel = ? AND channel_identifier = ?
        AND status IN (?, ?)
      ORDER BY last_message_at DESC, created_at DESC
      LIMIT 1`,
    [tenantId, channel, channelIdentifier, CONVERSATION_STATUS.OPEN, CONVERSATION_STATUS.HANDOFF_REQUESTED],
  );
}

async function findById(conversationId, tenantId) {
  return db.queryOne(
    `SELECT c.conversation_id, c.tenant_id, c.branch_id, c.tenant_customer_id, c.channel,
            c.channel_identifier, c.display_name, c.mode, c.current_intent, c.workflow_state,
            c.workflow_context, c.status, c.last_message_at, c.created_at,
            ci.name AS customer_name, ci.phone AS customer_phone
       FROM customer_conversations c
       LEFT JOIN tenant_customers tc ON tc.tenant_customer_id = c.tenant_customer_id
       LEFT JOIN customer_identities ci ON ci.customer_id = tc.customer_id
      WHERE c.conversation_id = ? AND c.tenant_id = ?`,
    [conversationId, tenantId],
  );
}

async function create({
  tenantId,
  branchId = null,
  tenantCustomerId = null,
  channel,
  channelIdentifier,
  displayName = null,
  mode,
  status,
}) {
  const conversationId = generateId();
  await db.query(
    `INSERT INTO customer_conversations
       (conversation_id, tenant_id, branch_id, tenant_customer_id, channel,
        channel_identifier, display_name, mode, status, last_message_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
    [conversationId, tenantId, branchId, tenantCustomerId, channel, channelIdentifier, displayName, mode, status],
  );
  return conversationId;
}

async function update(conversationId, tenantId, fields) {
  const allowed = ['tenant_customer_id', 'display_name', 'mode', 'status', 'branch_id', 'current_intent', 'workflow_state', 'workflow_context'];
  const updates = [];
  const values = [];
  for (const key of allowed) {
    if (fields[key] !== undefined) {
      updates.push(`${key} = ?`);
      values.push(fields[key]);
    }
  }
  if (!updates.length) return;
  await db.query(
    `UPDATE customer_conversations SET ${updates.join(', ')}, updated_at = NOW()
      WHERE conversation_id = ? AND tenant_id = ?`,
    [...values, conversationId, tenantId],
  );
}

async function touch(conversationId) {
  await db.query(
    'UPDATE customer_conversations SET last_message_at = NOW(), updated_at = NOW() WHERE conversation_id = ?',
    [conversationId],
  );
}

async function listByTenant(tenantId, { status, channel, page = 1, limit = 30 } = {}) {
  const offset = (page - 1) * limit;
  const conditions = ['c.tenant_id = ?'];
  const params = [tenantId];
  if (status) { conditions.push('c.status = ?'); params.push(status); }
  if (channel) { conditions.push('c.channel = ?'); params.push(channel); }
  const where = `WHERE ${conditions.join(' AND ')}`;

  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT c.conversation_id, c.channel, c.channel_identifier, c.display_name, c.mode, c.status,
              c.current_intent, c.workflow_state, c.last_message_at, c.created_at, c.tenant_customer_id,
              ci.name AS customer_name, ci.phone AS customer_phone,
              (
                SELECT m.body FROM customer_conversation_messages m
                 WHERE m.conversation_id = c.conversation_id
                 ORDER BY m.created_at DESC LIMIT 1
              ) AS last_message
         FROM customer_conversations c
         LEFT JOIN tenant_customers tc ON tc.tenant_customer_id = c.tenant_customer_id
         LEFT JOIN customer_identities ci ON ci.customer_id = tc.customer_id
         ${where}
        ORDER BY c.last_message_at DESC, c.created_at DESC
        LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    ),
    db.query(`SELECT COUNT(*) AS total FROM customer_conversations c ${where}`, params),
  ]);
  return { rows, total };
}

async function findMessageByProviderId(providerMessageId) {
  if (!providerMessageId) return null;
  return db.queryOne(
    'SELECT message_id, conversation_id FROM customer_conversation_messages WHERE provider_message_id = ?',
    [providerMessageId],
  );
}

async function appendMessage({
  tenantId,
  conversationId,
  senderType,
  senderUserId = null,
  body,
  providerMessageId = null,
  metadata = null,
}) {
  const messageId = generateId();
  try {
    await db.query(
      `INSERT INTO customer_conversation_messages
         (message_id, conversation_id, tenant_id, sender_type, sender_user_id, body, provider_message_id, metadata_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        messageId,
        conversationId,
        tenantId,
        senderType,
        senderUserId,
        body,
        providerMessageId,
        metadata ? JSON.stringify(metadata) : null,
      ],
    );
  } catch (err) {
    if (providerMessageId && (err.code === 'ER_DUP_ENTRY' || err.errno === 1062)) {
      const existing = await findMessageByProviderId(providerMessageId);
      return existing?.message_id || messageId;
    }
    throw err;
  }
  await touch(conversationId);
  return messageId;
}

async function listMessages(conversationId, tenantId, { afterId, limit = 100 } = {}) {
  if (afterId) {
    const after = await db.queryOne(
      `SELECT created_at FROM customer_conversation_messages
        WHERE message_id = ? AND conversation_id = ? AND tenant_id = ?`,
      [afterId, conversationId, tenantId],
    );
    if (!after) return [];
    return db.query(
      `SELECT message_id, sender_type, sender_user_id, body, provider_message_id, metadata_json, created_at
         FROM customer_conversation_messages
        WHERE conversation_id = ? AND tenant_id = ? AND created_at > ?
        ORDER BY created_at ASC
        LIMIT ?`,
      [conversationId, tenantId, after.created_at, limit],
    );
  }
  return db.query(
    `SELECT message_id, sender_type, sender_user_id, body, provider_message_id, metadata_json, created_at
       FROM customer_conversation_messages
      WHERE conversation_id = ? AND tenant_id = ?
      ORDER BY created_at ASC
      LIMIT ?`,
    [conversationId, tenantId, limit],
  );
}

async function createWebsiteSession({ tenantId, conversationId, tokenHash, expiresAt }) {
  const sessionId = generateId();
  await db.query(
    `INSERT INTO website_chat_sessions (session_id, tenant_id, conversation_id, token_hash, expires_at)
     VALUES (?, ?, ?, ?, ?)`,
    [sessionId, tenantId, conversationId, tokenHash, expiresAt],
  );
  return sessionId;
}

async function findWebsiteSession(tokenHash) {
  return db.queryOne(
    `SELECT s.session_id, s.tenant_id, s.conversation_id, s.expires_at
       FROM website_chat_sessions s
      WHERE s.token_hash = ? AND s.expires_at > NOW()`,
    [tokenHash],
  );
}

module.exports = {
  findOpenByChannel,
  findById,
  create,
  update,
  touch,
  listByTenant,
  findMessageByProviderId,
  appendMessage,
  listMessages,
  createWebsiteSession,
  findWebsiteSession,
};
