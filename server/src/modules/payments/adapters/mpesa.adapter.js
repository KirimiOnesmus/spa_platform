'use strict';

const PaymentProviderAdapter = require('./base.adapter');
const { toMsisdn, darajaTimestamp } = require('../../../utils/mpesaStk');

const OAUTH_URLS = {
  sandbox: 'https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials',
  production: 'https://api.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials',
};

function validateCredentials(credentials) {
  const errors = [];
  if (!credentials || typeof credentials !== 'object') return ['credentials object is required'];
  if (!String(credentials.consumerKey || '').trim()) errors.push('consumerKey is required');
  if (!String(credentials.consumerSecret || '').trim()) errors.push('consumerSecret is required');
  return errors;
}

class MpesaAdapter extends PaymentProviderAdapter {
  constructor() {
    super('mpesa');
  }

  validateConfig({ credentials, accountCredentials }) {
    const errors = validateCredentials(credentials);
    if (accountCredentials) {
      if (!String(accountCredentials.shortcode || '').trim()) errors.push('tenant account shortcode is required');
      if (!String(accountCredentials.passkey || '').trim()) errors.push('tenant account passkey is required');
    }
    return { valid: errors.length === 0, errors };
  }

  async testConnection({ environment, credentials }) {
    const errors = validateCredentials(credentials);
    if (errors.length) {
      return { ok: false, status: 'failed', message: errors.join('; ') };
    }

    const started = Date.now();
    try {
      const auth = Buffer.from(`${credentials.consumerKey}:${credentials.consumerSecret}`).toString('base64');
      const response = await fetch(OAUTH_URLS[environment] || OAUTH_URLS.sandbox, {
        method: 'GET',
        headers: { Authorization: `Basic ${auth}` },
        signal: AbortSignal.timeout(10000),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.access_token) {
        const providerMessage = body.error_description || body.errorMessage || body.error || `HTTP ${response.status}`;
        return { ok: false, status: 'failed', message: `Daraja authentication failed: ${providerMessage}`, latencyMs: Date.now() - started };
      }
      return { ok: true, status: 'success', message: `Daraja ${environment} credentials authenticated successfully.`, latencyMs: Date.now() - started };
    } catch (error) {
      return { ok: false, status: 'failed', message: `Unable to reach Daraja: ${error.message}`, latencyMs: Date.now() - started };
    }
  }

  async createPaymentIntent({ environment, credentials, accountCredentials, amount, phone, accountReference, transactionDesc, callbackUrl }) {
    const normalizedPhone = toMsisdn(phone);
    if (!normalizedPhone) throw new Error('A valid Kenyan M-Pesa phone number is required.');
    const amountNumber = Number(amount);
    if (!Number.isFinite(amountNumber) || amountNumber <= 0) throw new Error('Payment amount must be greater than zero.');

    const auth = Buffer.from(`${credentials.consumerKey}:${credentials.consumerSecret}`).toString('base64');
    const oauthResponse = await fetch(OAUTH_URLS[environment] || OAUTH_URLS.sandbox, {
      method: 'GET',
      headers: { Authorization: `Basic ${auth}` },
      signal: AbortSignal.timeout(10000),
    });
    const oauth = await oauthResponse.json().catch(() => ({}));
    if (!oauthResponse.ok || !oauth.access_token) throw new Error(oauth.error_description || 'Daraja authentication failed.');

    const timestamp = darajaTimestamp();
    const shortcode = String(accountCredentials.shortcode);
    const password = Buffer.from(`${shortcode}${accountCredentials.passkey}${timestamp}`).toString('base64');
    const endpoint = environment === 'production'
      ? 'https://api.safaricom.co.ke/mpesa/stkpush/v1/processrequest'
      : 'https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest';

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${oauth.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        BusinessShortCode: shortcode,
        Password: password,
        Timestamp: timestamp,
        TransactionType: accountCredentials.transactionType || 'CustomerPayBillOnline',
        Amount: Math.round(amountNumber),
        PartyA: normalizedPhone,
        PartyB: shortcode,
        PhoneNumber: normalizedPhone,
        CallBackURL: callbackUrl,
        AccountReference: String(accountReference || 'PAYMENT').slice(0, 12),
        TransactionDesc: String(transactionDesc || 'Payment').slice(0, 13),
      }),
      signal: AbortSignal.timeout(15000),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || !body.ResponseCode || String(body.ResponseCode) !== '0') {
      throw new Error(body.errorMessage || body.ResponseDescription || `Daraja STK request failed (HTTP ${response.status}).`);
    }
    return {
      status: 'pending',
      merchantRequestId: body.MerchantRequestID,
      checkoutRequestId: body.CheckoutRequestID,
      resultCode: body.ResponseCode,
      resultDescription: body.ResponseDescription,
      rawResponse: body,
    };
  }

  async handleWebhook(payload) {
    return { provider: 'mpesa', received: true, payload };
  }
}

module.exports = MpesaAdapter;
