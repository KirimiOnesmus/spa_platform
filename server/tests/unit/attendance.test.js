'use strict';

const { generateCardNumber } = require('../../src/utils/cardNumber');
const { resolveScanAction, SCAN_ACTION } = require('../../src/utils/shiftToggle');
const { LIMITS } = require('../../src/config/constants');

describe('generateCardNumber', () => {
  test('emits a fixed-length numeric string', () => {
    const number = generateCardNumber();
    expect(number).toHaveLength(LIMITS.ID_CARD_NUMBER_LENGTH);
    expect(number).toMatch(/^\d+$/);
  });

  test('does not collide across a large sample', () => {
    const sample = Array.from({ length: 400 }, () => generateCardNumber());
    expect(new Set(sample).size).toBe(sample.length);
  });

  test('uses rejection sampling against the supplied RNG', () => {
    // 250 and above are rejected (250 % 10 would bias toward 0).
    const bytes = Buffer.from([255, 249, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    const number = generateCardNumber(() => bytes);
    expect(number).toHaveLength(LIMITS.ID_CARD_NUMBER_LENGTH);
    expect(number.startsWith('9')).toBe(true);
    expect(number.includes('0') && number[0] === '0').toBe(false);
  });
});

describe('resolveScanAction', () => {
  const now = new Date('2026-08-29T10:00:00.000Z');

  test('clocks in when there is no open shift', () => {
    expect(resolveScanAction(null, { now }).action).toBe(SCAN_ACTION.CLOCK_IN);
    expect(resolveScanAction(undefined, { now }).action).toBe(SCAN_ACTION.CLOCK_IN);
  });

  test('debounces a second tap inside the window', () => {
    const openShift = { clock_in_at: new Date(now.getTime() - 15_000) };
    const result = resolveScanAction(openShift, { now, debounceSeconds: 60 });
    expect(result.action).toBe(SCAN_ACTION.DEBOUNCE);
  });

  test('clocks out once the debounce window has elapsed', () => {
    const openShift = { clock_in_at: new Date(now.getTime() - 61_000) };
    const result = resolveScanAction(openShift, { now, debounceSeconds: 60 });
    expect(result.action).toBe(SCAN_ACTION.CLOCK_OUT);
  });
});

describe('token hash round-trip', () => {
  let cryptoUtil;

  beforeAll(() => {
    process.env.NODE_ENV = 'test';
    process.env.FIELD_ENCRYPTION_KEY = 'a'.repeat(64);
    process.env.MYSQL_HOST = 'localhost';
    process.env.MYSQL_PORT = '3306';
    process.env.MYSQL_DATABASE = 'test';
    process.env.MYSQL_USER = 'test';
    process.env.MYSQL_PASSWORD = 'test';
    process.env.MONGODB_URI = 'mongodb://localhost/test';
    process.env.REDIS_HOST = 'localhost';
    process.env.REDIS_PORT = '6379';
    process.env.JWT_PRIVATE_KEY_BASE64 = Buffer.from('placeholder-private').toString('base64');
    process.env.JWT_PUBLIC_KEY_BASE64 = Buffer.from('placeholder-public').toString('base64');
    process.env.JWT_ISSUER = 'spa-platform';
    process.env.JWT_AUDIENCE = 'spa-platform-api';
    process.env.TOTP_ISSUER = 'SPA Platform';
    process.env.STORE_PROXY_SECRET = 'test-proxy-secret';
    process.env.STORE_SYNC_URI = 'mongodb://localhost/test';

    cryptoUtil = require('../../src/utils/crypto');
  });

  test('hashToken is stable and matches a second hash of the same raw token', () => {
    const raw = cryptoUtil.generateToken(32);
    const first = cryptoUtil.hashToken(raw);
    const second = cryptoUtil.hashToken(raw);
    expect(first).toBe(second);
    expect(first).toHaveLength(64);
    expect(cryptoUtil.hashToken(`${raw}x`)).not.toBe(first);
  });
});
