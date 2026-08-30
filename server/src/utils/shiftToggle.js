'use strict';

const { LIMITS } = require('../config/constants');

const SCAN_ACTION = Object.freeze({
  CLOCK_IN:  'clock_in',
  CLOCK_OUT: 'clock_out',
  DEBOUNCE:  'debounce',
});

// Pure decision for a badge scan. An open shift clocks out, unless the last
// clock-in was so recent it is almost certainly a double-read of the same tap.
function resolveScanAction(openShift, {
  now = new Date(),
  debounceSeconds = LIMITS.ATTENDANCE_SCAN_DEBOUNCE_SECONDS,
} = {}) {
  if (!openShift) return { action: SCAN_ACTION.CLOCK_IN };

  const clockedInAt = new Date(openShift.clock_in_at);
  if (Number.isNaN(clockedInAt.getTime())) return { action: SCAN_ACTION.CLOCK_OUT };

  const elapsedSeconds = (now.getTime() - clockedInAt.getTime()) / 1000;
  if (elapsedSeconds < debounceSeconds) {
    return { action: SCAN_ACTION.DEBOUNCE, elapsedSeconds };
  }

  return { action: SCAN_ACTION.CLOCK_OUT, elapsedSeconds };
}

module.exports = { resolveScanAction, SCAN_ACTION };
