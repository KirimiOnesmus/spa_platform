'use strict';

const argon2 = require('argon2');


const ARGON2_OPTIONS = {
  type:        argon2.argon2id,
  memoryCost:  65536,   // 64 MB
  timeCost:    3,       // iterations
  parallelism: 4,
};


async function hashPassword(password) {
  if (typeof password !== 'string' || password.length === 0) {
    throw new TypeError('hashPassword() requires a non-empty string');
  }
  return argon2.hash(password, ARGON2_OPTIONS);
}


async function verifyPassword(hash, password) {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}


function needsRehash(hash) {
  return argon2.needsRehash(hash, ARGON2_OPTIONS);
}

module.exports = { hashPassword, verifyPassword, needsRehash };
