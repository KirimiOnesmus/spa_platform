'use strict';

const db = require('../../config/database');
const { decrypt, generateId } = require('../../utils/crypto');
const { toMsisdn, isSandboxTestMsisdn, isPublicHttpsCallback } = require('../../utils/mpesaStk');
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

async function resolveProviderConfig(provider, environment) {
  if (environment) {
    const exact = await db.queryOne(
      `SELECT * FROM payment_provider_configs WHERE provider = ? AND environment = ? AND status = 'active'`,
      [provider, environment],
    );
    if (exact) return exact;
  }
  return db.queryOne(
    `SELECT * FROM payment_provider_configs
      WHERE provider = ? AND status = 'active'
      ORDER BY CASE environment WHEN 'sandbox' THEN 0 ELSE 1 END, updated_at DESC
      LIMIT 1`,
    [provider],
  );
}

async function createPaymentIntent({ tenantId, branchId, referenceType, referenceId, tenantCustomerId, amount, paymentPurpose = 'full', phone, accountReference, transactionDesc, provider = 'mpesa', environment, payerPhone }) {
  const account = await resolveAccount({ tenantId, branchId, provider });
  if (!account) return { success: false, reason: 'PAYMENT_ACCOUNT_NOT_CONFIGURED' };

  const providerConfig = await resolveProviderConfig(provider, environment);
  if (!providerConfig) return { success: false, reason: 'PROVIDER_NOT_CONFIGURED' };
  const resolvedEnvironment = providerConfig.environment || environment || 'sandbox';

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

  const validation = adapter.validateConfig({ environment: resolvedEnvironment, credentials: platformCredentials, accountCredentials: tenantCredentials });
  if (!validation.valid) return { success: false, reason: 'INVALID_PROVIDER_CONFIGURATION', errors: validation.errors };

  const msisdn = toMsisdn(phone || payerPhone);
  if (!msisdn) return { success: false, reason: 'PAYER_PHONE_INVALID' };
  if (resolvedEnvironment === 'sandbox' && !isSandboxTestMsisdn(msisdn)) {
    return { success: false, reason: 'SANDBOX_PHONE' };
  }

  const callbackUrl = publicApiBaseUrl()
    ? `${publicApiBaseUrl()}${providerConfig.callback_path}`
    : providerConfig.callback_path;
  if (!isPublicHttpsCallback(callbackUrl)) {
    return { success: false, reason: 'CALLBACK_URL_NOT_PUBLIC' };
  }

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
    payerPhone: payerPhone || phone || null,
  });

  try {
    const result = await adapter.createPaymentIntent({
      environment: resolvedEnvironment,
      credentials: platformCredentials,
      accountCredentials: tenantCredentials,
      amount,
      phone: msisdn,
      accountReference: accountReference || referenceId,
      transactionDesc: transactionDesc || 'SPA System payment',
      callbackUrl,
      paymentId,
    });

    const attemptId = generateId();
    await db.query(`INSERT INTO payment_attempts
      (attempt_id, payment_id, tenant_id, account_id, provider, merchant_request_id, checkout_request_id, provider_request_id, payer_phone, status, result_code, result_description, response_payload)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`, [
      attemptId, paymentId, tenantId, account.account_id, provider,
      result.merchantRequestId || null, result.checkoutRequestId || null, result.providerRequestId || null,
      payerPhone || phone || null,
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

  const settled = await db.withTransaction(async (conn) => {
    const attempt = await db.queryOne(
      'SELECT * FROM payment_attempts WHERE provider = ? AND checkout_request_id = ? FOR UPDATE',
      ['mpesa', stk.CheckoutRequestID],
      conn,
    );
    if (!attempt) return { ok: true, ignored: true };

    const success = Number(stk.ResultCode) === 0;
    const alreadyFinal = attempt.status === 'confirmed' || (attempt.status === 'failed' && !success);
    if (!alreadyFinal) {
      const resultItems = Array.isArray(stk.CallbackMetadata?.Item) ? stk.CallbackMetadata.Item : [];
      const metadata = Object.fromEntries(resultItems.filter((item) => item?.Name).map((item) => [item.Name, item.Value]));
      await db.query(
        `UPDATE payment_attempts
            SET status = ?, result_code = ?, result_description = ?, response_payload = ?, updated_at = NOW()
          WHERE attempt_id = ? AND tenant_id = ?`,
        [success ? 'confirmed' : 'failed', String(stk.ResultCode ?? ''), stk.ResultDesc || null, JSON.stringify(callback), attempt.attempt_id, attempt.tenant_id],
        conn,
      );
      await db.query(
        `UPDATE payments
            SET status = ?, gateway_ref = ?, gateway_response = ?,
                confirmed_at = CASE WHEN ? = 1 THEN COALESCE(confirmed_at, NOW()) ELSE confirmed_at END,
                receipt_number = CASE WHEN ? = 1 THEN COALESCE(receipt_number, 'RCPT-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' || UPPER(REPLACE(payment_id, '-', ''))) ELSE receipt_number END,
                receipt_issued_at = CASE WHEN ? = 1 THEN COALESCE(receipt_issued_at, NOW()) ELSE receipt_issued_at END,
                updated_at = NOW()
          WHERE payment_id = ? AND tenant_id = ?`,
        [success ? 'confirmed' : 'failed', metadata.MpesaReceiptNumber || stk.CheckoutRequestID, JSON.stringify(callback), success ? 1 : 0, success ? 1 : 0, success ? 1 : 0, attempt.payment_id, attempt.tenant_id],
        conn,
      );
    }

    return {
      ok: true,
      confirmed: success || attempt.status === 'confirmed',
      duplicate: alreadyFinal,
      paymentId: attempt.payment_id,
      tenantId: attempt.tenant_id,
    };
  });

  if (settled.confirmed && settled.paymentId) {
    const { onHoldPaymentSettled } = require('./holdPayment.service');
    await onHoldPaymentSettled({ paymentId: settled.paymentId, tenantId: settled.tenantId });
  }

  return settled;
}

module.exports = { resolveAccount, resolveProviderConfig, createPaymentIntent, handleMpesaCallback };
