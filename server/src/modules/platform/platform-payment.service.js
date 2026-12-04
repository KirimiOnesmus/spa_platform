'use strict';

const db = require('../../config/database');
const { encrypt } = require('../../utils/crypto');
const { generateId } = require('../../utils/crypto');

const PROVIDERS = ['mpesa', 'kcb', 'equity', 'im_bank', 'cash'];

function normalizeAccount(row) {
  return {
    accountId: row.account_id,
    tenantId: row.tenant_id,
    tenantName: row.tenant_name,
    tenantSlug: row.tenant_slug,
    branchId: row.branch_id,
    branchName: row.branch_name,
    provider: row.provider,
    accountName: row.account_name,
    merchantReference: row.merchant_reference ?? null,
    isDefault: Boolean(row.is_default),
    isActive: Boolean(row.is_active),
    verificationStatus: row.verification_status ?? 'unverified',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function listAccounts({ tenantId, provider, status, search, page = 1, limit = 25 }) {
  const conditions = ['pa.tenant_id IS NOT NULL'];
  const params = [];

  if (tenantId) { conditions.push('pa.tenant_id = ?'); params.push(tenantId); }
  if (provider) { conditions.push('pa.provider = ?'); params.push(provider); }
  if (status === 'active' || status === 'inactive') {
    conditions.push('pa.is_active = ?'); params.push(status === 'active' ? 1 : 0);
  }
  if (search) {
    conditions.push('(t.name ILIKE ? OR t.slug ILIKE ? OR pa.account_name ILIKE ? OR pa.provider ILIKE ?)');
    const q = `%${search}%`;
    params.push(q, q, q, q);
  }

  const where = `WHERE ${conditions.join(' AND ')}`;
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(9, Math.max(1, Number(limit) || 9));
  const offset = (safePage - 1) * safeLimit;

  const [rows, countRows, tenantRows, [summary = {}]] = await Promise.all([
    db.query(`
      SELECT pa.account_id, pa.tenant_id, t.name AS tenant_name, t.slug AS tenant_slug,
             pa.branch_id, b.name AS branch_name, pa.provider, pa.account_name,
             pa.merchant_reference, pa.is_default, pa.is_active, pa.verification_status, pa.created_at, pa.updated_at
        FROM payment_accounts pa
        JOIN tenants t ON t.tenant_id = pa.tenant_id
        LEFT JOIN branches b ON b.branch_id = pa.branch_id AND b.tenant_id = pa.tenant_id
       ${where}
       ORDER BY t.name ASC, pa.is_active DESC, pa.is_default DESC, pa.created_at DESC
       LIMIT ? OFFSET ?`, [...params, safeLimit, offset]),
    db.query(`SELECT COUNT(*) AS total FROM payment_accounts pa JOIN tenants t ON t.tenant_id = pa.tenant_id ${where}`, params),
    db.query(`
      SELECT t.tenant_id, t.name, t.slug, t.status,
             COUNT(pa.account_id) AS account_count,
             SUM(CASE WHEN pa.is_active = 1 THEN 1 ELSE 0 END) AS active_account_count
        FROM tenants t
        LEFT JOIN payment_accounts pa ON pa.tenant_id = t.tenant_id
       ${tenantId ? 'WHERE t.tenant_id = ?' : ''}
       GROUP BY t.tenant_id
       ORDER BY t.name ASC`, tenantId ? [tenantId] : []),
    db.query(`SELECT
        COUNT(*) FILTER (WHERE pa.is_active = 1) AS active,
        COUNT(*) FILTER (WHERE pa.is_default = 1 AND pa.is_active = 1) AS defaults
      FROM payment_accounts pa JOIN tenants t ON t.tenant_id = pa.tenant_id ${where}`, params),
  ]);

  return {
    rows: rows.map(normalizeAccount),
    total: Number(countRows[0]?.total ?? 0),
    page: safePage,
    limit: safeLimit,
    pages: Math.max(1, Math.ceil(Number(countRows[0]?.total ?? 0) / safeLimit)),
    summary: { active: Number(summary.active ?? 0), defaults: Number(summary.defaults ?? 0) },
    tenants: tenantRows.map(row => ({
      tenantId: row.tenant_id,
      name: row.name,
      slug: row.slug,
      status: row.status,
      accountCount: Number(row.account_count ?? 0),
      activeAccountCount: Number(row.active_account_count ?? 0),
    })),
  };
}

async function getAccount(accountId) {
  const row = await db.queryOne(`
    SELECT pa.account_id, pa.tenant_id, t.name AS tenant_name, t.slug AS tenant_slug,
           pa.branch_id, b.name AS branch_name, pa.provider, pa.account_name,
           pa.merchant_reference, pa.is_default, pa.is_active, pa.verification_status, pa.created_at, pa.updated_at
      FROM payment_accounts pa
      JOIN tenants t ON t.tenant_id = pa.tenant_id
      LEFT JOIN branches b ON b.branch_id = pa.branch_id AND b.tenant_id = pa.tenant_id
     WHERE pa.account_id = ?`, [accountId]);
  return row ? normalizeAccount(row) : null;
}

async function createAccount({ tenantId, branchId, provider, accountName, merchantReference, isDefault, credentials, createdBy }) {
  if (!PROVIDERS.includes(provider)) return { success: false, reason: 'INVALID_PROVIDER' };

  const tenant = await db.queryOne('SELECT tenant_id FROM tenants WHERE tenant_id = ?', [tenantId]);
  if (!tenant) return { success: false, reason: 'TENANT_NOT_FOUND' };

  if (branchId) {
    const branch = await db.queryOne('SELECT branch_id FROM branches WHERE branch_id = ? AND tenant_id = ?', [branchId, tenantId]);
    if (!branch) return { success: false, reason: 'BRANCH_NOT_FOUND' };
  }

  const accountId = generateId();
  const credentialsRef = encrypt(JSON.stringify(credentials ?? {}));

  await db.withTransaction(async conn => {
    if (isDefault) {
      await db.query('UPDATE payment_accounts SET is_default = 0, updated_at = NOW() WHERE tenant_id = ?', [tenantId], conn);
    }
    await db.query(`
      INSERT INTO payment_accounts
        (account_id, tenant_id, branch_id, provider, account_name, merchant_reference, credentials_ref, is_default, is_active, verification_status, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'verified', ?)`,
      [accountId, tenantId, branchId ?? null, provider, accountName, merchantReference ?? null, credentialsRef, isDefault ? 1 : 0, createdBy ?? null], conn);
  });

  return { success: true, account: await getAccount(accountId) };
}

async function updateAccount(accountId, { branchId, provider, accountName, merchantReference, isDefault, isActive, credentials, verificationStatus }) {
  const existing = await db.queryOne('SELECT account_id, tenant_id FROM payment_accounts WHERE account_id = ?', [accountId]);
  if (!existing) return { success: false, reason: 'NOT_FOUND' };

  if (branchId !== undefined && branchId !== null) {
    const branch = await db.queryOne('SELECT branch_id FROM branches WHERE branch_id = ? AND tenant_id = ?', [branchId, existing.tenant_id]);
    if (!branch) return { success: false, reason: 'BRANCH_NOT_FOUND' };
  }

  await db.withTransaction(async conn => {
    if (isDefault === true) {
      await db.query('UPDATE payment_accounts SET is_default = 0, updated_at = NOW() WHERE tenant_id = ? AND account_id <> ?', [existing.tenant_id, accountId], conn);
    }

    const updates = [];
    const values = [];
    if (branchId !== undefined) { updates.push('branch_id = ?'); values.push(branchId || null); }
    if (provider !== undefined) { updates.push('provider = ?'); values.push(provider); }
    if (accountName !== undefined) { updates.push('account_name = ?'); values.push(accountName); }
    if (merchantReference !== undefined) { updates.push('merchant_reference = ?'); values.push(merchantReference || null); }
    if (isDefault !== undefined) { updates.push('is_default = ?'); values.push(Boolean(isDefault)); }
    if (isActive !== undefined) { updates.push('is_active = ?'); values.push(Boolean(isActive)); }
    if (verificationStatus !== undefined) { updates.push('verification_status = ?'); values.push(verificationStatus); }
    if (credentials !== undefined) {
      updates.push('credentials_ref = ?');
      values.push(encrypt(JSON.stringify(credentials)));
      updates.push("verification_status = 'verified'");
    }

    if (updates.length) {
      await db.query(`UPDATE payment_accounts SET ${updates.join(', ')}, updated_at = NOW() WHERE account_id = ? AND tenant_id = ?`, [...values, accountId, existing.tenant_id], conn);
    }
  });

  return { success: true, account: await getAccount(accountId) };
}

module.exports = { listAccounts, getAccount, createAccount, updateAccount, PROVIDERS };
