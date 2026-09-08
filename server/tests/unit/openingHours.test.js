'use strict';

const {
  parseOpeningHours,
  formatOpeningHoursLabel,
  stringifyOpeningHours,
} = require('../../src/utils/openingHours');

describe('openingHours', () => {
  it('fills defaults when empty', () => {
    const hours = parseOpeningHours(null);
    expect(hours.mon.open).toBe('08:00');
    expect(hours.sun.closed).toBe(false);
  });

  it('formats a full-week same window', () => {
    const label = formatOpeningHoursLabel(null);
    expect(label).toMatch(/Mon – Sun/);
  });

  it('round-trips JSON', () => {
    const json = stringifyOpeningHours({ sun: { closed: true, open: '09:00', close: '13:00' } });
    const parsed = parseOpeningHours(json);
    expect(parsed.sun.closed).toBe(true);
    expect(parsed.mon.open).toBe('08:00');
  });
});
