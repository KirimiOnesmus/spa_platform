'use strict';

const {
  rangesOverlap,
  weekdayFromDate,
  timeToMinutes,
  minutesToTime,
  addMinutes,
  addDaysIso,
  isCoveredBySchedule,
  overlapsTimeOff,
  slotMinutes,
} = require('../../src/utils/availabilityMath');

describe('availability engine helpers', () => {
  test('detects overlapping minute ranges', () => {
    expect(rangesOverlap(900, 960, 930, 990)).toBe(true);
    expect(rangesOverlap(900, 960, 960, 1020)).toBe(false);
    expect(rangesOverlap(900, 960, 840, 900)).toBe(false);
  });

  test('walks calendar dates without timezone drift', () => {
    expect(addDaysIso('2026-09-11', 1)).toBe('2026-09-12');
    expect(addDaysIso('2026-09-30', 1)).toBe('2026-10-01');
  });

  test('maps calendar dates to weekday with Sunday = 0', () => {
    expect(weekdayFromDate('2026-09-01')).toBe(2);
    expect(weekdayFromDate('2026-09-06')).toBe(0);
  });

  test('formats minute offsets as clock times', () => {
    expect(minutesToTime(540)).toBe('09:00:00');
    expect(minutesToTime(615)).toBe('10:15:00');
  });

  test('requires the full slot to sit inside a working window', () => {
    const rows = [{ weekday: 2, start_time: '09:00:00', end_time: '17:00:00', status: 'active' }];
    const { startMin, endMin } = slotMinutes('16:00:00', 90);
    expect(isCoveredBySchedule(rows, 2, startMin, endMin)).toBe(false);
    expect(isCoveredBySchedule(rows, 2, ...Object.values(slotMinutes('10:00:00', 60)))).toBe(true);
    expect(isCoveredBySchedule(rows, 1, 600, 660)).toBe(false);
  });

  test('treats leave as blocking when windows overlap', () => {
    const leave = [{ starts_at: '2026-09-01T08:00:00', ends_at: '2026-09-01T12:00:00', status: 'active' }];
    expect(overlapsTimeOff(leave, new Date('2026-09-01T10:00:00'), new Date('2026-09-01T11:00:00'))).toBe(true);
    expect(overlapsTimeOff(leave, new Date('2026-09-01T12:00:00'), new Date('2026-09-01T13:00:00'))).toBe(false);
  });
});
