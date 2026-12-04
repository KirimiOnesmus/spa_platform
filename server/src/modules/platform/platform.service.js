'use strict';

const tenantRepo = require('../../repositories/tenant.repository');
const { proxyRead, proxyHealth } = require('../../config/storeClient');
const db    = require('../../config/database');
const redis = require('../../config/redis');
const crypto = require('crypto');
const { generateId, hashToken } = require('../../utils/crypto');
const { API_SCOPE_DEFINITIONS, sanitizeScopes } = require('../../config/apiScopes');
const apiClientRequestLogRepo = require('../../repositories/apiClientRequestLog.repository');
const { parseOrigin } = require('../../utils/corsOrigins');




const PLATFORM_SETTING_DEFINITIONS = [
  { key: 'platform.name', label: 'Platform name', description: 'Name displayed across system-level emails and administrative surfaces.', type: 'text', defaultValue: 'SPA Platform' },
  { key: 'platform.support_email', label: 'Support email', description: 'Primary contact address for platform support.', type: 'email', defaultValue: '' },
  { key: 'platform.default_timezone', label: 'Default timezone', description: 'Timezone used when a tenant or branch does not provide one.', type: 'timezone', defaultValue: 'Africa/Nairobi' },
  { key: 'platform.default_currency', label: 'Default currency', description: 'Currency used as the platform-wide default for new tenants.', type: 'select', options: ['KES', 'USD', 'EUR', 'GBP'], defaultValue: 'KES' },
  { key: 'platform.allow_new_tenants', label: 'Allow new tenant provisioning', description: 'Controls whether System Admins can provision new tenants.', type: 'boolean', defaultValue: true },
  { key: 'platform.maintenance_mode', label: 'Maintenance mode', description: 'Places the platform into a controlled maintenance state.', type: 'boolean', defaultValue: false },
  { key: 'security.session_timeout_minutes', label: 'Session timeout', description: 'Default authenticated session lifetime in minutes.', type: 'number', min: 15, max: 10080, defaultValue: 480 },
  { key: 'security.max_login_attempts', label: 'Maximum login attempts', description: 'Maximum failed login attempts before rate limiting takes effect.', type: 'number', min: 3, max: 20, defaultValue: 5 },
  { key: 'security.password_min_length', label: 'Minimum password length', description: 'Minimum password length required by platform policy.', type: 'number', min: 8, max: 64, defaultValue: 12 },
  { key: 'booking.default_min_advance_hours', label: 'Minimum booking notice', description: 'Default advance notice required for new tenant bookings.', type: 'number', min: 0, max: 72, defaultValue: 2 },
  { key: 'booking.default_max_advance_days', label: 'Maximum booking window', description: 'Default number of days ahead a customer can book.', type: 'number', min: 1, max: 365, defaultValue: 90 },
  { key: 'booking.default_cancellation_hours', label: 'Cancellation window', description: 'Default cancellation window applied to new branches.', type: 'number', min: 0, max: 168, defaultValue: 24 },
  { key: 'notifications.email_enabled', label: 'Email notifications', description: 'Enable platform-managed email notification delivery.', type: 'boolean', defaultValue: true },
  { key: 'notifications.sms_enabled', label: 'SMS notifications', description: 'Enable platform-managed SMS notification delivery.', type: 'boolean', defaultValue: true },
  { key: 'audit.retention_days', label: 'Audit log retention', description: 'Number of days audit records should be retained by default.', type: 'number', min: 30, max: 3650, defaultValue: 365 },
];

async function getPlatformSettings() {
  const rows = await db.query(
    `SELECT setting_key AS settingKey, setting_value AS settingValue, description,
            is_secret AS isSecret, updated_by AS updatedBy, updated_at AS updatedAt
       FROM platform_settings
      ORDER BY setting_key ASC`,
  );
  const stored = new Map(rows.map(row => [row.settingKey, row]));

  return PLATFORM_SETTING_DEFINITIONS.map(definition => {
    const row = stored.get(definition.key);
    const value = row ? parsePlatformSettingValue(row.settingValue, definition) : definition.defaultValue;
    return {
      ...definition,
      value: definition.isSecret || row?.isSecret ? '[REDACTED]' : value,
      configured: Boolean(row),
      updatedBy: row?.updatedBy ?? null,
      updatedAt: row?.updatedAt ?? null,
    };
  });
}

function parsePlatformSettingValue(value, definition) {
  if (definition.type === 'boolean') return String(value).toLowerCase() === 'true' || String(value) === '1';
  if (definition.type === 'number') return Number(value);
  return String(value ?? '');
}

function normalizePlatformSettingValue(definition, value) {
  if (definition.type === 'boolean') return value ? 'true' : 'false';
  if (definition.type === 'number') return String(Number(value));
  return String(value ?? '').trim();
}

async function updatePlatformSettings(settings, actingUserId) {
  const definitionMap = new Map(PLATFORM_SETTING_DEFINITIONS.map(definition => [definition.key, definition]));
  const changed = [];

  for (const [key, rawValue] of Object.entries(settings || {})) {
    const definition = definitionMap.get(key);
    if (!definition) return { success: false, reason: 'UNKNOWN_SETTING', key };

    if (definition.type === 'number') {
      const value = Number(rawValue);
      if (!Number.isInteger(value) || value < definition.min || value > definition.max) {
        return { success: false, reason: 'INVALID_VALUE', key };
      }
    }
    if (definition.type === 'email' && rawValue) {
      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailPattern.test(String(rawValue).trim())) return { success: false, reason: 'INVALID_VALUE', key };
    }
    if (definition.options && !definition.options.includes(rawValue)) return { success: false, reason: 'INVALID_VALUE', key };

    const normalized = normalizePlatformSettingValue(definition, rawValue);
    const existing = await db.queryOne('SELECT setting_value AS settingValue FROM platform_settings WHERE setting_key = ?', [key]);
    if (!existing || String(existing.settingValue) !== normalized) {
      await db.query(
        `INSERT INTO platform_settings (setting_key, setting_value, description, is_secret, updated_by)
         VALUES (?, ?, ?, 0, ?)
         ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value, description = EXCLUDED.description, updated_by = EXCLUDED.updated_by`,
        [key, normalized, definition.description, actingUserId || null],
      );
      changed.push({ key, value: normalized });
    }
  }

  return { success: true, changed };
}

const ALLOWED_COLLECTIONS = [
  'tenants', 'branches', 'users', 'user_branch_assignments',
  'tenant_customers', 'customer_identities', 'audit_logs',
  'refresh_tokens', 'tenant_api_clients',
];

async function listTenants({ status, search, page, limit }) {
  const { rows, total } = await tenantRepo.findAll({ status, search, page, limit });
  return { rows, total };
}

async function createTenant(body) {
  const { name, slug, subscriptionPlan, defaultTimezone, primaryColor, secondaryColor, logoPath } = body;

  const existing = await tenantRepo.findBySlug(slug);
  if (existing) {
    return { success: false, reason: 'SLUG_TAKEN' };
  }

  const ctxTenantId = await tenantRepo.create({
    name, slug, subscriptionPlan, defaultTimezone,
    primaryColor, secondaryColor, logoPath, status: 'trial',
  });

  return { success: true, tenantId: ctxTenantId, name, slug, subscriptionPlan };
}

async function getTenantById(ctxTenantId) {
  const details = await tenantRepo.findDetailsById(ctxTenantId);
  if (!details) {
    return { success: false, reason: 'NOT_FOUND' };
  }
  return { success: true, ...details };
}

async function updateTenant(ctxTenantId, body, actingUserId) {
  const existing = await tenantRepo.findById(ctxTenantId);
  if (!existing) return { success: false, reason: 'NOT_FOUND' };

  const fields = {};
  if (body.name !== undefined) fields.name = body.name;
  if (body.slug !== undefined) fields.slug = body.slug;
  if (body.logoPath !== undefined) fields.logo_path = body.logoPath;
  if (body.primaryColor !== undefined) fields.primary_color = body.primaryColor;
  if (body.secondaryColor !== undefined) fields.secondary_color = body.secondaryColor;
  if (body.subscriptionPlan !== undefined) {
    fields.subscription_plan = body.subscriptionPlan;
    const { resolvePlanId } = require('../ai/planAccess');
    const planId = await resolvePlanId(body.subscriptionPlan);
    if (planId) fields.plan_id = planId;
  }
  if (body.defaultTimezone !== undefined) fields.default_timezone = body.defaultTimezone;

  if (fields.slug && fields.slug !== existing.slug) {
    const slugOwner = await tenantRepo.findBySlug(fields.slug);
    if (slugOwner && slugOwner.tenant_id !== ctxTenantId) {
      return { success: false, reason: 'SLUG_TAKEN' };
    }
  }

  const packageResult = await tenantRepo.updateManagementPackage(ctxTenantId, {
    tenantFields: fields,
    owner: body.owner,
    branches: body.branches,
    paymentAccounts: body.paymentAccounts,
    websiteOrigin: body.websiteOrigin,
    actingUserId,
  });

  return {
    success: true,
    tenant: await tenantRepo.findDetailsById(ctxTenantId),
    fields,
    package: packageResult,
  };
}
const STATUS_AUDIT_ACTION_MAP = {
  suspended: 'TENANT_SUSPENDED',
  active:    'TENANT_ACTIVATED',
  closed:    'TENANT_CLOSED',
};

async function updateTenantStatus(ctxTenantId, { status, reason }) {
  const tenant = await tenantRepo.findById(ctxTenantId);
  if (!tenant) {
    return { success: false, reason: 'NOT_FOUND' };
  }

  await tenantRepo.update(ctxTenantId, { status });

  return {
    success:         true,
    status,
    reasonNote:      reason,
    previousStatus:  tenant.status,
    auditActionKey:  STATUS_AUDIT_ACTION_MAP[status] || 'TENANT_UPDATED',
  };
}

async function getStoreHealth() {
  return proxyHealth();
}

async function getStoreCollection(collection, { ctxTenantId, page, limit }) {
  if (!ALLOWED_COLLECTIONS.includes(collection)) {
    return { success: false, reason: 'COLLECTION_NOT_ALLOWED' };
  }

  const data = await proxyRead(collection, { ctxTenantId, page, limit });
  return { success: true, data: data.data, meta: data.meta };
}

async function timedCheck(check) {
  const started = process.hrtime.bigint();
  try {
    await check();
    return { ok: true, latencyMs: Number(process.hrtime.bigint() - started) / 1e6 };
  } catch (error) {
    return { ok: false, latencyMs: Number(process.hrtime.bigint() - started) / 1e6, error: error.message };
  }
}

async function getDetailedHealth() {
  const [postgres, redisHealth, secondaryStore] = await Promise.all([
    timedCheck(() => db.checkConnection()),
    timedCheck(() => redis.checkConnection()),
    timedCheck(async () => {
      const result = await proxyHealth();
      if (!result || result.status === 'unreachable' || result.storeReady === false) {
        throw new Error(result?.error || 'Secondary store unavailable');
      }
      return result;
    }),
  ]);

  const memory = process.memoryUsage();
  const heapUsedPct = memory.heapTotal ? Math.round((memory.heapUsed / memory.heapTotal) * 100) : 0;
  const rssMb = Math.round((memory.rss / 1024 / 1024) * 10) / 10;
  const heapUsedMb = Math.round((memory.heapUsed / 1024 / 1024) * 10) / 10;
  const heapTotalMb = Math.round((memory.heapTotal / 1024 / 1024) * 10) / 10;

  return {
    status: postgres.ok && redisHealth.ok && secondaryStore.ok ? 'healthy' : 'degraded',
    postgres,
    redis: redisHealth,
    secondaryStore,
    application: {
      environment: process.env.NODE_ENV || 'development',
      nodeVersion: process.version,
      uptimeSeconds: Math.floor(process.uptime()),
      uptimeStartedAt: new Date(Date.now() - process.uptime() * 1000).toISOString(),
      pid: process.pid,
    },
    memory: { rssMb, heapUsedMb, heapTotalMb, heapUsedPct },
    timestamp: new Date().toISOString(),
  };
}


async function listApiClients({ search, tenantId, status, page = 1, limit = 9 } = {}) {
  const conditions = [];
  const params = [];
  if (tenantId) { conditions.push('c.tenant_id = ?'); params.push(tenantId); }
  if (status === 'active') conditions.push('c.is_active = 1');
  if (status === 'revoked') conditions.push('c.is_active = 0');
  if (search) {
    conditions.push('(c.name ILIKE ? OR c.client_key ILIKE ? OR t.name ILIKE ?)');
    const q = `%${search}%`; params.push(q, q, q);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(9, Math.max(1, Number(limit) || 9));
  const offset = (safePage - 1) * safeLimit;
  const [rows, [{ total }], [summary = {}]] = await Promise.all([db.query(
    `SELECT c.client_id AS clientId, c.tenant_id AS tenantId, t.name AS tenantName,
            c.name, c.environment, c.client_key AS clientKey, c.allowed_origins AS allowedOrigins,
            c.scopes, c.is_active AS isActive, c.last_used_at AS lastUsedAt,
            c.created_at AS createdAt, c.updated_at AS updatedAt
       FROM tenant_api_clients c
       JOIN tenants t ON t.tenant_id = c.tenant_id
       ${where}
      ORDER BY c.created_at DESC LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset],
  ), db.query(`SELECT COUNT(*) AS total FROM tenant_api_clients c JOIN tenants t ON t.tenant_id = c.tenant_id ${where}`, params),
  db.query(`SELECT COUNT(*) FILTER (WHERE c.is_active = 1) AS active, COUNT(*) FILTER (WHERE c.is_active = 0) AS revoked FROM tenant_api_clients c JOIN tenants t ON t.tenant_id = c.tenant_id ${where}`, params)]);
  return {
    rows: rows.map(row => ({ ...row, isActive: Boolean(row.isActive), allowedOrigins: parseOrigins(row.allowedOrigins), scopes: parseScopeColumn(row.scopes) })),
    meta: { total, page: safePage, limit: safeLimit, pages: Math.max(1, Math.ceil(total / safeLimit)), summary },
  };
}

function parseScopeColumn(value) {
  if (!value) return [];
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    return sanitizeScopes(parsed);
  } catch {
    return [];
  }
}

function normalizeOrigins(list) {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.map((item) => parseOrigin(item)).filter(Boolean))];
}

function parseOrigins(value) {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return normalizeOrigins(Array.isArray(parsed) ? parsed : []);
  } catch {
    return normalizeOrigins(String(value).split(/\r?\n/).map((x) => x.trim()).filter(Boolean));
  }
}

function clientKey() { return `client_${crypto.randomBytes(18).toString('hex')}`; }
function clientSecret(environment = 'production') {
  const prefix = environment === 'sandbox' ? 'sk_test_' : 'sk_live_';
  return `${prefix}${crypto.randomBytes(32).toString('hex')}`;
}

async function getApiClient(clientId) {
  const row = await db.queryOne(
    `SELECT c.client_id AS clientId, c.tenant_id AS tenantId, t.name AS tenantName,
            c.name, c.environment, c.client_key AS clientKey, c.allowed_origins AS allowedOrigins,
            c.scopes, c.is_active AS isActive, c.last_used_at AS lastUsedAt,
            c.revoked_at AS revokedAt,
            c.created_at AS createdAt, c.updated_at AS updatedAt
       FROM tenant_api_clients c
       JOIN tenants t ON t.tenant_id = c.tenant_id
      WHERE c.client_id = ?`, [clientId],
  );
  if (!row) return null;
  return { ...row, isActive: Boolean(row.isActive), allowedOrigins: parseOrigins(row.allowedOrigins), scopes: parseScopeColumn(row.scopes) };
}

async function createApiClient({ tenantId, name, environment = 'production', allowedOrigins = [], scopes = [] }, createdBy) {
  if (!tenantId || !name) return { success: false, reason: 'INVALID' };
  const tenant = await tenantRepo.findById(tenantId);
  if (!tenant) return { success: false, reason: 'TENANT_NOT_FOUND' };
  const envName = environment === 'sandbox' ? 'sandbox' : 'production';
  const id = generateId();
  const key = clientKey();
  const secret = clientSecret(envName);
  const hash = hashToken(secret);
  await db.query(
    `INSERT INTO tenant_api_clients
      (client_id, tenant_id, name, environment, client_key, client_secret_hash, allowed_origins, scopes, is_active, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    [id, tenantId, name.trim(), envName, key, hash, JSON.stringify(normalizeOrigins(allowedOrigins)), JSON.stringify(sanitizeScopes(scopes)), createdBy || null],
  );
  return { success: true, clientId: id, clientKey: key, clientSecret: secret, environment: envName, scopes: sanitizeScopes(scopes) };
}

async function updateApiClient(clientId, { name, environment, allowedOrigins, scopes }) {
  const existing = await db.queryOne('SELECT client_id FROM tenant_api_clients WHERE client_id = ?', [clientId]);
  if (!existing) return { success: false, reason: 'NOT_FOUND' };
  const fields = []; const values = [];
  if (name !== undefined) { fields.push('name = ?'); values.push(String(name).trim()); }
  if (environment !== undefined) { fields.push('environment = ?'); values.push(environment === 'sandbox' ? 'sandbox' : 'production'); }
  if (allowedOrigins !== undefined) { fields.push('allowed_origins = ?'); values.push(JSON.stringify(normalizeOrigins(allowedOrigins))); }
  if (scopes !== undefined) { fields.push('scopes = ?'); values.push(JSON.stringify(sanitizeScopes(scopes))); }
  if (fields.length) { values.push(clientId); await db.query(`UPDATE tenant_api_clients SET ${fields.join(', ')} WHERE client_id = ?`, values); }
  return { success: true, client: await getApiClient(clientId) };
}

async function revokeApiClient(clientId) {
  const result = await db.query('UPDATE tenant_api_clients SET is_active = 0, revoked_at = NOW() WHERE client_id = ?', [clientId]);
  if (!result.affectedRows) return { success: false, reason: 'NOT_FOUND' };
  return { success: true };
}

function listApiScopes() {
  return API_SCOPE_DEFINITIONS;
}

async function listApiClientActivity(query) {
  return apiClientRequestLogRepo.findAll(query);
}

module.exports = {
  listTenants,
  createTenant,
  getTenantById,
  updateTenant,
  updateTenantStatus,
  getStoreHealth,
  getStoreCollection,
  getDetailedHealth,
  listApiClients,
  getApiClient,
  createApiClient,
  updateApiClient,
  revokeApiClient,
  listApiScopes,
  listApiClientActivity,
  getPlatformSettings,
  updatePlatformSettings,
};
