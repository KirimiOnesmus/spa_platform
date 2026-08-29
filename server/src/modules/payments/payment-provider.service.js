'use strict';

const db = require('../../config/database');
const { decrypt, generateId } = require('../../utils/crypto');
const paymentRepository = require('../../repositories/payment.repository');
const { getPaymentProviderAdapter } = require('./adapters');

function publicApiBaseUrl() {
  return String(process.env.PUBLIC_API_BASE_URL || process.env.API_PUBLIC_BASE_URL || '').replace(/\/$/, '');
}

async function resolveAccount({ tenantId, branchId, provider }) {
  const params = [tenantId];
  const providerClause = provider ? ' AND provider = ?' : '';
  if (provider) params.push(provider);
  const branchClause = branchId ? ' AND (branch_id = ? OR branch_id IS NULL)' : ' AND branch_id IS NULL';
  if (branchId) params.push(branchId);

  const rows = await db.query(`
    SELECT account_id, tenant_id, branch_id, provider, account_name, credentials_ref, is_default
      FROM payment_accounts
     WHERE tenant_id = ? AND is_active = 1 ${providerClause} ${branchClause}
     ORDER BY CASE WHEN branch_id IS NOT NULL THEN 0 ELSE 1 END, is_default DESC, created_at ASC
     LIMIT 1`, params);
  return rows[0] || null;
}

async function resolveProviderConfig(provider, environment = 'production') {
  return db.queryOne(`SELECT * FROM payment_provider_configs WHERE provider = ? AND environment = ? AND status = 'active'`, [provider, environment]);
}

async function createPaymentIntent({ tenantId, branchId, referenceType, referenceId, tenantCustomerId, amount, paymentPurpose = 'full', phone, accountReference, transactionDesc, provider = 'mpesa', environment = 'production' }) {
  const account = await resolveAccount({ tenantId, branchId, provider });
  if (!account) return { success: false, reason: 'PAYMENT_ACCOUNT_NOT_CONFIGURED' };

  const providerConfig = await resolveProviderConfig(provider, environment);
  if (!providerConfig) return { success: false, reason: 'PROVIDER_NOT_CONFIGURED' };

  const adapter = getPaymentProviderAdapter(provider);
  if (!adapter) return { success: false, reason: 'PROVIDER_UNSUPPORTED' };

  let platformCredentials = {};
  let tenantCredentials = {};
  try {
    platformCredentials = providerConfig.credentials_ref ? JSON.parse(decrypt(providerConfig.credentials_ref)) : {};
    tenantCredentials = account.credentials_ref ? JSON.parse(decrypt(account.credentials_ref)) : {};
  } catch {
    return { success: false, reason: 'CREDENTIALS_UNREADABLE' };
  }

  const validation = adapter.validateConfig({ environment, credentials: platformCredentials, accountCredentials: tenantCredentials });
  if (!validation.valid) return { success: false, reason: 'INVALID_PROVIDER_CONFIGURATION', errors: validation.errors };

  const paymentId = await paymentRepository.createPayment({
    tenantId,
    branchId,
    accountId: account.account_id,
    referenceType,
    referenceId,
    tenantCustomerId,
    amount,
    paymentMethod: provider,
    paymentPurpose,
  });

  try {
    const result = await adapter.createPaymentIntent({
      environment,
      credentials: platformCredentials,
      accountCredentials: tenantCredentials,
      amount,
      phone,
      accountReference: accountReference || referenceId,
      transactionDesc: transactionDesc || 'SPA System payment',
      callbackUrl: publicApiBaseUrl() ? `${publicApiBaseUrl()}${providerConfig.callback_path}` : providerConfig.callback_path,
      paymentId,
    });

    const attemptId = generateId();
    await db.query(`INSERT INTO payment_attempts
      (attempt_id, payment_id, tenant_id, payment_account_id, provider, merchant_request_id, checkout_request_id, provider_request_id, status, result_code, result_description, response_payload)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`, [
      attemptId, paymentId, tenantId, account.account_id, provider,
      result.merchantRequestId || null, result.checkoutRequestId || null, result.providerRequestId || null,
      result.resultCode || null, result.resultDescription || null,
      result.rawResponse ? JSON.stringify(result.rawResponse) : null,
    ]);

    if (result.checkoutRequestId) {
      await db.query('UPDATE payments SET gateway_ref = ?, updated_at = NOW() WHERE payment_id = ? AND tenant_id = ?', [result.checkoutRequestId, paymentId, tenantId]);
    }

    return { success: true, paymentId, attemptId, provider, status: result.status || 'pending', providerReference: result.checkoutRequestId || result.providerRequestId || null };
  } catch (error) {
    await db.query('UPDATE payments SET status = ?, updated_at = NOW() WHERE payment_id = ? AND tenant_id = ?', ['failed', paymentId, tenantId]);
    throw error;
  }
}

async function handleMpesaCallback(callback) {
  const stk = callback?.Body?.stkCallback;
  if (!stk?.CheckoutRequestID) return { ok: false, reason: 'INVALID_CALLBACK' };

  const attempt = await db.queryOne('SELECT * FROM payment_attempts WHERE provider = ? AND checkout_request_id = ?', ['mpesa', stk.CheckoutRequestID]);
  if (!attempt) return { ok: true, ignored: true };

  const success = Number(stk.ResultCode) === 0;
  const resultItems = Array.isArray(stk.CallbackMetadata?.Item) ? stk.CallbackMetadata.Item : [];
  const metadata = Object.fromEntries(resultItems.filter(item => item?.Name).map(item => [item.Name, item.Value]));

  await db.withTransaction(async conn => {
    await db.query(`UPDATE payment_attempts SET status = ?, result_code = ?, result_description = ?, response_payload = ?, updated_at = NOW() WHERE attempt_id = ? AND tenant_id = ?`, [success ? 'confirmed' : 'failed', String(stk.ResultCode ?? ''), stk.ResultDesc || null, JSON.stringify(callback), attempt.attempt_id, attempt.tenant_id], conn);
    await db.query(`UPDATE payments SET status = ?, gateway_ref = ?, gateway_response = ?, confirmed_at = CASE WHEN ? = 1 THEN NOW() ELSE confirmed_at END, updated_at = NOW() WHERE payment_id = ? AND tenant_id = ?`, [success ? 'confirmed' : 'failed', metadata.MpesaReceiptNumber || stk.CheckoutRequestID, JSON.stringify(callback), success ? 1 : 0, attempt.payment_id, attempt.tenant_id], conn);
  });

  return { ok: true, confirmed: success, paymentId: attempt.payment_id, tenantId: attempt.tenant_id };
}

module.exports = { resolveAccount, resolveProviderConfig, createPaymentIntent, handleMpesaCallback };
