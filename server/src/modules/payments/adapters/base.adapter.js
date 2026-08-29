'use strict';

class PaymentProviderAdapter {
  constructor(provider) {
    this.provider = provider;
  }

  validateConfig() {
    return { valid: true, errors: [] };
  }

  async testConnection() {
    return {
      ok: false,
      status: 'not_supported',
      message: `${this.provider} connection testing is not implemented yet.`,
    };
  }

  async createPaymentIntent() {
    throw new Error(`${this.provider} payment adapter does not implement createPaymentIntent yet.`);
  }

  async handleWebhook() {
    throw new Error(`${this.provider} payment adapter does not implement handleWebhook yet.`);
  }
}

module.exports = PaymentProviderAdapter;
