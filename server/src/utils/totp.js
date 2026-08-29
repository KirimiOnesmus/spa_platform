'use strict';

const { authenticator } = require('otplib');
const qrcode            = require('qrcode');
const env               = require('../config/env');
const { encrypt, decrypt } = require('./crypto');


authenticator.options = {
  window: 1,    // ±1 step tolerance
  step:   30,   // 30-second TOTP period (RFC standard)
};


function generateTotpSecret(userEmail) {
  const secret = authenticator.generateSecret(32); // 160-bit entropy

  const provisioningUri = authenticator.keyuri(
    userEmail,
    env.totp.issuer,
    secret,
  );

  return { secret, provisioningUri };
}


async function generateQrCode(provisioningUri) {
  return qrcode.toDataURL(provisioningUri, {
    errorCorrectionLevel: 'M',
    width: 256,
  });
}


function verifyTotp(encryptedSecret, code) {
  try {
    const secret = decrypt(encryptedSecret);
    return authenticator.verify({ token: code, secret });
  } catch {
    return false;
  }
}


function encryptTotpSecret(rawSecret) {
  return encrypt(rawSecret);
}

module.exports = {
  generateTotpSecret,
  generateQrCode,
  verifyTotp,
  encryptTotpSecret,
};
