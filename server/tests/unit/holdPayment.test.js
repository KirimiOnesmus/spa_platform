'use strict';

const { decideHoldPaymentOutcome } = require('../../src/utils/holdPaymentMath');

describe('hold payment reconciliation', () => {
  test('confirms immediately while the hold is still active', () => {
    expect(decideHoldPaymentOutcome({
      hold: { status: 'active', appointment_id: null },
      slotOk: false,
    })).toEqual({ action: 'confirm', reason: 'HOLD_ACTIVE' });
  });

  test('does not create a second appointment for a duplicate callback', () => {
    expect(decideHoldPaymentOutcome({
      hold: { status: 'converted', appointment_id: 'appt-1' },
      slotOk: true,
    })).toEqual({ action: 'noop', reason: 'ALREADY_CONVERTED' });
  });

  test('late payment still confirms when the slot is free', () => {
    expect(decideHoldPaymentOutcome({
      hold: { status: 'expired', appointment_id: null },
      slotOk: true,
    })).toEqual({ action: 'confirm', reason: 'LATE_SLOT_FREE' });
  });

  test('late payment opens an exception when the slot was taken', () => {
    expect(decideHoldPaymentOutcome({
      hold: { status: 'expired', appointment_id: null },
      slotOk: false,
    })).toEqual({ action: 'exception', reason: 'slot_taken' });
  });

  test('does not book a cancelled hold even if the slot looks free', () => {
    expect(decideHoldPaymentOutcome({
      hold: { status: 'cancelled', appointment_id: null },
      slotOk: true,
    })).toEqual({ action: 'exception', reason: 'hold_cancelled' });
  });
});
