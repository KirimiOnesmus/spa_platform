'use strict';

const db = require('../../config/database');
const { encrypt, decrypt, generateId } = require('../../utils/crypto');
const { getPaymentProviderAdapter } = require('../payments/adapters');

const PROVIDERS = [
  { id: 'mpesa', name: 'M-Pesa / Daraja', webhookPath: '/api/v1/webhooks/payments/mpesa' },
  { id: 'kcb', name: 'KCB', webhookPath: '/api/v1/webhooks/payments/kcb' },
  { id: 'equity', name: 'Equity', webhookPath: '/api/v1/webhooks/payments/equity' },
  { id: 'im_bank', name: 'I&M Bank', webhookPath: '/api/v1/webhooks/payments/im_bank' },
  { id: 'cash', name: 'Cash', webhookPath: '/api/v1/webhooks/payments/cash' },
];

function providerDefinition(provider) {
  return PROVIDERS.find(item => item.id === provider) || null;
}

function publicApiBaseUrl() {
  return String(process.env.PUBLIC_API_BASE_URL || process.env.API_PUBLIC_BASE_URL || '').replace(/\/$/, '');
}

function normalize(row) {
  const definition = providerDefinition(row.provider);
  const base = publicApiBaseUrl();
  return {
    providerConfigId: row.provider_config_id,
    provider: row.provider,
    providerName: definition?.name || row.provider,
    environment: row.environment,
    status: row.status,
    callbackPath: row.callback_path,
    callbackUrl: base ? `${base}${row.callback_path}` : row.callback_path,
    credentialsConfigured: Boolean(row.credentials_ref),
    webhookSecretConfigured: Boolean(row.webhook_secret_ref),
    lastTestStatus: row.last_test_status,
    lastTestedAt: row.last_tested_at,
    lastTestMessage: row.last_test_message,
    updatedAt: row.updated_at,
    createdAt: row.created_at,
  };
}

async function listProviderConfigs() {
  const rows = await db.query('SELECT * FROM payment_provider_configs ORDER BY provider ASC, environment ASC');
  const byKey = new Map(rows.map(row => [`${row.provider}:${row.environment}`, normalize(row)]));
  return PROVIDERS.flatMap(provider => ['sandbox', 'production'].map(environment => {
    const configured = byKey.get(`${provider.id}:${environment}`);
    return configured || {
      providerConfigId: null,
      provider: provider.id,
      providerName: provider.name,
      environment,
      status: 'inactive',
      callbackPath: provider.webhookPath,
      callbackUrl: publicApiBaseUrl() ? `${publicApiBaseUrl()}${provider.webhookPath}` : provider.webhookPath,
      credentialsConfigured: false,
      webhookSecretConfigured: false,
      lastTestStatus: 'never',
      lastTestedAt: null,
      lastTestMessage: null,
      updatedAt: null,
      createdAt: null,
    };
  }));
}

async function getProviderConfig(providerConfigId) {
  const row = await db.queryOne('SELECT * FROM payment_provider_configs WHERE provider_config_id = ?', [providerConfigId]);
  return row ? normalize(row) : null;
}

async function getRawProviderConfig(providerConfigId) {
  return db.queryOne('SELECT * FROM payment_provider_configs WHERE provider_config_id = ?', [providerConfigId]);
}

async function saveProviderConfig({ provider, environment, status, credentials, webhookSecret, createdBy, updatedBy }) {
  const definition = providerDefinition(provider);
  if (!definition) return { success: false, reason: 'INVALID_PROVIDER' };

  const existing = await db.queryOne('SELECT provider_config_id FROM payment_provider_configs WHERE provider = ? AND environment = ?', [provider, environment]);
  const providerConfigId = existing?.provider_config_id || generateId();
  const credentialsRef = credentials !== undefined ? encrypt(JSON.stringify(credentials)) : undefined;
  const webhookSecretRef = webhookSecret !== undefined && webhookSecret !== null && webhookSecret !== '' ? encrypt(String(webhookSecret)) : undefined;
  if (status === 'active' && !credentialsRef && !existing) return { success: false, reason: 'CREDENTIALS_REQUIRED' };

  if (existing) {
    const updates = ['status = ?', 'updated_by = ?'];
    const values = [status, updatedBy || null];
    if (credentialsRef !== undefined) { updates.push('credentials_ref = ?'); values.push(credentialsRef); }
    if (webhookSecretRef !== undefined) { updates.push('webhook_secret_ref = ?'); values.push(webhookSecretRef); }
    await db.query(`UPDATE payment_provider_configs SET ${updates.join(', ')}, updated_at = NOW() WHERE provider_config_id = ?`, [...values, providerConfigId]);
  } else {
    await db.query(`INSERT INTO payment_provider_configs
      (provider_config_id, provider, environment, status, credentials_ref, webhook_secret_ref, callback_path, created_by, updated_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [providerConfigId, provider, environment, status, credentialsRef || null, webhookSecretRef || null, definition.webhookPath, createdBy || null, updatedBy || null]);
  }

  return { success: true, config: await getProviderConfig(providerConfigId) };
}

async function testProvider(providerConfigId) {
  const row = await getRawProviderConfig(providerConfigId);
  if (!row) return { success: false, reason: 'NOT_FOUND' };

  let credentials = {};
  if (row.credentials_ref) {
    try { credentials = JSON.parse(decrypt(row.credentials_ref)); }
    catch { return { success: false, reason: 'CREDENTIALS_UNREADABLE' }; }
  }

  const adapter = getPaymentProviderAdapter(row.provider);
  if (!adapter) return { success: false, reason: 'INVALID_PROVIDER' };

  const validation = adapter.validateConfig({ environment: row.environment, credentials });
  if (!validation.valid) {
    await db.query(`UPDATE payment_provider_configs SET last_test_status = 'failed', last_tested_at = NOW(), last_test_message = ?, updated_at = NOW() WHERE provider_config_id = ?`, [validation.errors.join('; '), providerConfigId]);
    return { success: false, reason: 'INVALID_CREDENTIALS', message: validation.errors.join('; '), config: await getProviderConfig(providerConfigId) };
  }

  const result = await adapter.testConnection({ environment: row.environment, credentials });
  const dbStatus = ['success', 'failed', 'not_supported'].includes(result.status) ? result.status : 'failed';
  await db.query(`UPDATE payment_provider_configs SET last_test_status = ?, last_tested_at = NOW(), last_test_message = ?, updated_at = NOW() WHERE provider_config_id = ?`, [dbStatus, result.message?.slice(0, 500) || null, providerConfigId]);

  return { success: result.ok, reason: result.ok ? undefined : 'TEST_FAILED', result, config: await getProviderConfig(providerConfigId) };
}

module.exports = { listProviderConfigs, getProviderConfig, saveProviderConfig, testProvider, PROVIDERS };
