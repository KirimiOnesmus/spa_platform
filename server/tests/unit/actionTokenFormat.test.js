'use strict';

const { sanitizeActionToken } = require('../../src/utils/actionTokenFormat');

describe('public action tokens', () => {
  test('strips a trailing period copied from chat', () => {
    const token = 'a1eb7e2efe57927b862a822fa2a964225d2c4bb406330f1a64a2bb51a19fd65a';
    expect(sanitizeActionToken(`${token}.`)).toBe(token);
    expect(sanitizeActionToken(token)).toBe(token);
  });

  test('rejects tokens that are not 64 hex characters', () => {
    expect(sanitizeActionToken('not-a-token')).toBe('not-a-token');
    expect(/^[a-f0-9]{64}$/.test(sanitizeActionToken('abc.'))).toBe(false);
  });
});
