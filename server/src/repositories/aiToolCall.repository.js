'use strict';

const db = require('../config/database');
const { generateId } = require('../utils/crypto');

async function recordToolCall({
  tenantId,
  conversationId,
  tenantCustomerId,
  toolName,
  inputSummary,
  resultSummary,
  status,
  latencyMs,
}) {
  const toolCallId = generateId();
  await db.query(
    `INSERT INTO ai_tool_calls
       (tool_call_id, tenant_id, conversation_id, tenant_customer_id, tool_name,
        input_summary, result_summary, status, latency_ms)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      toolCallId,
      tenantId,
      conversationId || null,
      tenantCustomerId || null,
      toolName,
      inputSummary || null,
      resultSummary || null,
      status,
      latencyMs ?? null,
    ],
  );
  return toolCallId;
}

async function listByTenant(tenantId, { page = 1, limit = 40 } = {}) {
  const offset = (page - 1) * limit;
  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT tool_call_id, conversation_id, tenant_customer_id, tool_name,
              input_summary, result_summary, status, latency_ms, created_at
         FROM ai_tool_calls
        WHERE tenant_id = ?
        ORDER BY created_at DESC
        LIMIT ? OFFSET ?`,
      [tenantId, limit, offset],
    ),
    db.query('SELECT COUNT(*) AS total FROM ai_tool_calls WHERE tenant_id = ?', [tenantId]),
  ]);
  return { rows, total };
}

async function listRecent({ page = 1, limit = 40 } = {}) {
  const offset = (page - 1) * limit;
  const [rows, [{ total }]] = await Promise.all([
    db.query(
      `SELECT tc.tool_call_id, tc.tenant_id, t.name AS tenant_name, tc.tool_name,
              tc.status, tc.latency_ms, tc.created_at, tc.input_summary, tc.result_summary
         FROM ai_tool_calls tc
         JOIN tenants t ON t.tenant_id = tc.tenant_id
        ORDER BY tc.created_at DESC
        LIMIT ? OFFSET ?`,
      [limit, offset],
    ),
    db.query('SELECT COUNT(*) AS total FROM ai_tool_calls'),
  ]);
  return { rows, total };
}

async function getActivePrompt() {
  return db.queryOne(
    `SELECT v.version_id, v.version, v.model, v.system_prompt, a.name AS agent_name
       FROM ai_agent_versions v
       JOIN ai_agents a ON a.agent_id = v.agent_id
      WHERE v.is_active = 1 AND a.status = 'active' AND a.tenant_id IS NULL
      ORDER BY v.version DESC
      LIMIT 1`,
  );
}

module.exports = { recordToolCall, listByTenant, listRecent, getActivePrompt };
