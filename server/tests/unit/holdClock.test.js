'use strict';

const { holdExpiryMs, isHoldLive } = require('../../src/utils/holdClock');

describe('hold clock', () => {
  test('reads a naive MySQL DATETIME as UTC, not Nairobi local time', () => {
    const now = Date.parse('2026-09-02T13:00:00Z');
    const storedUtc = '2026-09-02 13:10:00';
    expect(holdExpiryMs(storedUtc)).toBe(Date.parse('2026-09-02T13:10:00Z'));
    expect(isHoldLive({ status: 'active', expires_at: storedUtc }, now)).toBe(true);
    expect(isHoldLive({ status: 'active', expires_at: storedUtc }, now + 11 * 60_000)).toBe(false);
  });

  test('a UTC DATETIME string is not treated as already expired in UTC+3', () => {
    const nowNairobi = Date.parse('2026-09-02T16:01:00+03:00');
    expect(isHoldLive({
      status: 'active',
      expires_at: '2026-09-02 13:10:00',
    }, nowNairobi)).toBe(true);
  });

  test('inactive holds are never live', () => {
    expect(isHoldLive({
      status: 'expired',
      expires_at: '2099-01-01 00:00:00',
    })).toBe(false);
  });
});
