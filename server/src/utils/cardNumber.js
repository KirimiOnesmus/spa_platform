'use strict';

const crypto = require('crypto');
const { LIMITS } = require('../config/constants');

// Numeric and fixed-length so it can be read aloud, typed into a fallback form and
// printed under a barcode. Not a security value — the QR token is.
function generateCardNumber(randomBytes = crypto.randomBytes) {
  const digits = [];
  while (digits.length < LIMITS.ID_CARD_NUMBER_LENGTH) {
    for (const byte of randomBytes(LIMITS.ID_CARD_NUMBER_LENGTH)) {
      // Rejection sampling keeps the digit distribution uniform.
      if (byte < 250) digits.push(byte % 10);
      if (digits.length === LIMITS.ID_CARD_NUMBER_LENGTH) break;
    }
  }
  return digits.join('');
}

module.exports = { generateCardNumber };
