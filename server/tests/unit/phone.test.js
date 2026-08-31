'use strict';

const { normalizePhone } = require('../../src/utils/phone');

describe('normalizePhone', () => {
  test('local 07 series becomes +254', () => {
    expect(normalizePhone('0712345678')).toBe('+254712345678');
    expect(normalizePhone('07 123 45678')).toBe('+254712345678');
  });

  test('international +254 is kept', () => {
    expect(normalizePhone('+254712345678')).toBe('+254712345678');
    expect(normalizePhone('254712345678')).toBe('+254712345678');
  });

  test('rejects junk', () => {
    expect(normalizePhone('abc')).toBeNull();
  });
});
