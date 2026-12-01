'use strict';

const db = require('../config/database');
const { generateId } = require('../utils/crypto');

async function getValue(tenantId, key) {
  const row = await db.queryOne(
    `SELECT setting_value FROM tenant_settings
      WHERE tenant_id = ? AND setting_key = ? AND branch_id IS NULL`,
    [tenantId, key],
  );
  return row?.setting_value ?? null;
}

async function upsertValue(tenantId, key, value, userId = null) {
  await db.query(
    `INSERT INTO tenant_settings (setting_id, tenant_id, setting_key, setting_value, updated_by)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (tenant_id, setting_key) WHERE branch_id IS NULL DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_by = EXCLUDED.updated_by`,
    [generateId(), tenantId, key, String(value), userId],
  );
}

async function findTenantIdByKeyValue(key, value) {
  const row = await db.queryOne(
    `SELECT tenant_id FROM tenant_settings
      WHERE setting_key = ? AND setting_value = ?
      LIMIT 1`,
    [key, value],
  );
  return row?.tenant_id ?? null;
}

async function listValuesByKey(key) {
  const rows = await db.query(
    `SELECT setting_value FROM tenant_settings
      WHERE setting_key = ? AND branch_id IS NULL AND setting_value IS NOT NULL AND setting_value <> ''`,
    [key],
  );
  return rows.map((row) => row.setting_value);
}

module.exports = { getValue, upsertValue, findTenantIdByKeyValue, listValuesByKey };
