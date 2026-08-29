'use strict';

const crypto = require('crypto');
const env    = require('../config/env');



const ALGORITHM  = 'aes-256-gcm';
const IV_BYTES   = 16;
const TAG_BYTES  = 16;
const KEY_BYTES  = 32;


const FIELD_KEY = Buffer.from(env.encryption.fieldKey, 'hex');

if (FIELD_KEY.length !== KEY_BYTES) {
  throw new Error(
    `FIELD_ENCRYPTION_KEY must decode to exactly ${KEY_BYTES} bytes (${KEY_BYTES * 2} hex chars)`,
  );
}


function generateToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}


function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}


function safeCompare(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length) {
    crypto.timingSafeEqual(Buffer.alloc(1), Buffer.alloc(1));
    return false;
  }
  try {
    return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
  } catch {
    return false;
  }
}


function encrypt(plaintext) {
  if (typeof plaintext !== 'string') {
    throw new TypeError('encrypt() requires a string');
  }

  const iv     = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, FIELD_KEY, iv);

  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);

  const authTag = cipher.getAuthTag();

  return [
    iv.toString('hex'),
    authTag.toString('hex'),
    encrypted.toString('hex'),
  ].join(':');
}


function decrypt(encryptedString) {
  if (typeof encryptedString !== 'string') {
    throw new TypeError('decrypt() requires a string');
  }

  const parts = encryptedString.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted string format');
  }

  const [ivHex, authTagHex, ciphertextHex] = parts;

  const iv         = Buffer.from(ivHex, 'hex');
  const authTag    = Buffer.from(authTagHex, 'hex');
  const ciphertext = Buffer.from(ciphertextHex, 'hex');

  const decipher = crypto.createDecipheriv(ALGORITHM, FIELD_KEY, iv);
  decipher.setAuthTag(authTag);

  try {
    return Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    
    throw new Error('Decryption failed — data may be tampered or key mismatch');
  }
}


function generateId() {
  return crypto.randomUUID();
}

module.exports = {
  generateToken,
  hashToken,
  safeCompare,
  encrypt,
  decrypt,
  generateId,
};
