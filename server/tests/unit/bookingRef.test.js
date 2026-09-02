'use strict';

const { toPublicRef, parsePublicRef } = require('../../src/utils/bookingRef');

describe('bookingRef', () => {
  test('shortens a UUID to RB- plus the first six hex characters', () => {
    expect(toPublicRef('e1fceb4d-ac65-4e6c-a0d9-69a3138a34ad')).toBe('RB-E1FCEB');
  });

  test('parses the short ref, UUID, and a hex prefix with a letter', () => {
    expect(parsePublicRef('RB-E1FCEB')).toEqual({ kind: 'prefix', value: 'e1fceb' });
    expect(parsePublicRef('e1fceb4d-ac65-4e6c-a0d9-69a3138a34ad')).toEqual({
      kind: 'uuid',
      value: 'e1fceb4d-ac65-4e6c-a0d9-69a3138a34ad',
    });
    expect(parsePublicRef('E1FCEB')).toEqual({ kind: 'prefix', value: 'e1fceb' });
  });

  test('does not treat a Kenyan mobile as a booking reference', () => {
    expect(parsePublicRef('0712345678')).toBeNull();
    expect(parsePublicRef('+254712345678')).toBeNull();
  });
});
