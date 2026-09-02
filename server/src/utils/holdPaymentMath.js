'use strict';

const { BOOKING_HOLD_STATUS } = require('../config/constants');

function decideHoldPaymentOutcome({ hold, slotOk }) {
  if (!hold) return { action: 'ignore', reason: 'HOLD_MISSING' };
  if (hold.appointment_id || hold.status === BOOKING_HOLD_STATUS.CONVERTED) {
    return { action: 'noop', reason: 'ALREADY_CONVERTED' };
  }
  if (hold.status === BOOKING_HOLD_STATUS.CANCELLED) {
    return { action: 'exception', reason: 'hold_cancelled' };
  }
  if (hold.status === BOOKING_HOLD_STATUS.ACTIVE) {
    return { action: 'confirm', reason: 'HOLD_ACTIVE' };
  }
  if (hold.status === BOOKING_HOLD_STATUS.EXPIRED || hold.status === BOOKING_HOLD_STATUS.RELEASED) {
    if (slotOk) return { action: 'confirm', reason: 'LATE_SLOT_FREE' };
    return { action: 'exception', reason: 'slot_taken' };
  }
  return { action: 'exception', reason: 'hold_unusable' };
}

module.exports = { decideHoldPaymentOutcome };
