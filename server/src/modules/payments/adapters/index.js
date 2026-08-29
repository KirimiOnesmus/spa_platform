'use strict';

const PaymentProviderAdapter = require('./base.adapter');
const MpesaAdapter = require('./mpesa.adapter');

const adapters = {
  mpesa: new MpesaAdapter(),
  kcb: new PaymentProviderAdapter('kcb'),
  equity: new PaymentProviderAdapter('equity'),
  im_bank: new PaymentProviderAdapter('im_bank'),
  cash: new PaymentProviderAdapter('cash'),
};

function getPaymentProviderAdapter(provider) {
  return adapters[provider] || null;
}

module.exports = { getPaymentProviderAdapter };
