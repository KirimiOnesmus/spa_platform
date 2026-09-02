'use strict';

const { AI_WORKFLOW_STATE } = require('../../src/config/constants');
const { advancePayment, claimedPaid } = require('../../src/modules/ai/paymentFlow');
const { sanitizeCustomerReply } = require('../../src/utils/aiGuardrails');

function mockRun(handlers) {
  const calls = [];
  async function run(name, args) {
    calls.push({ name, args });
    return handlers[name] ? handlers[name](args) : { error: `missing ${name}`, status: 'error' };
  }
  return { run, calls };
}

describe('Payment AI', () => {
  const ctx = {
    tenantId: 't1',
    displayName: 'Ada',
    channel: 'whatsapp',
    channelIdentifier: '+254712000000',
  };

  test('quotes the deposit after a hold and does not start STK yet', async () => {
    const { run, calls } = mockRun({
      check_payment_status: () => ({ data: { confirmed: false }, status: 'ok' }),
      calculate_deposit: () => ({ data: { amount: 1500, purpose: 'deposit' }, status: 'ok' }),
    });
    const stepped = await advancePayment({
      ctx,
      context: { holdId: 'h1' },
      userMessage: '',
      run,
    });
    expect(stepped.workflowState).toBe(AI_WORKFLOW_STATE.HOLD_CREATED);
    expect(stepped.clarify).toMatch(/1,500/);
    expect(calls.some((c) => c.name === 'create_payment_request')).toBe(false);
    expect(stepped.facts.paymentConfirmed).toBe(false);
  });

  test('starts a payment request when the customer says pay', async () => {
    const { run, calls } = mockRun({
      check_payment_status: () => ({ data: { confirmed: false }, status: 'ok' }),
      calculate_deposit: () => ({ data: { amount: 1500 }, status: 'ok' }),
      create_payment_request: () => ({ data: { payment_id: 'p1', amount: 1500, status: 'pending' }, status: 'ok' }),
    });
    const stepped = await advancePayment({
      ctx,
      context: { holdId: 'h1' },
      userMessage: 'pay',
      run,
    });
    expect(stepped.workflowState).toBe(AI_WORKFLOW_STATE.PAYMENT_PENDING);
    expect(calls.some((c) => c.name === 'create_payment_request')).toBe(true);
    expect(stepped.clarify).toMatch(/M-Pesa prompt/i);
    expect(stepped.facts.paymentConfirmed).toBe(false);
  });

  test('explains missing platform Daraja config instead of a generic failure', async () => {
    const { run } = mockRun({
      check_payment_status: () => ({ data: { confirmed: false }, status: 'ok' }),
      calculate_deposit: () => ({ data: { amount: 3000 }, status: 'ok' }),
      create_payment_request: () => ({ error: 'PROVIDER_NOT_CONFIGURED', status: 'error' }),
    });
    const stepped = await advancePayment({
      ctx,
      context: { holdId: 'h1' },
      userMessage: '0796161027',
      run,
    });
    expect(stepped.clarify).toMatch(/not connected on the platform/i);
    expect(stepped.clarify).not.toMatch(/could not start the payment request/i);
  });

  test('explains sandbox cannot prompt a live phone', async () => {
    const { run } = mockRun({
      check_payment_status: () => ({ data: { confirmed: false }, status: 'ok' }),
      calculate_deposit: () => ({ data: { amount: 3000 }, status: 'ok' }),
      create_payment_request: () => ({ error: 'SANDBOX_PHONE', status: 'error' }),
    });
    const stepped = await advancePayment({
      ctx,
      context: { holdId: 'h1' },
      userMessage: '0796161027',
      run,
    });
    expect(stepped.clarify).toMatch(/test mode/i);
    expect(stepped.clarify).not.toMatch(/Safaricom did not send the prompt/i);
  });

  test('does not treat I paid as confirmation', async () => {
    expect(claimedPaid('I paid already')).toBe(true);
    const { run } = mockRun({
      check_payment_status: () => ({ data: { confirmed: false, appointment_id: null }, status: 'ok' }),
      calculate_deposit: () => ({ data: { amount: 1500 }, status: 'ok' }),
    });
    const stepped = await advancePayment({
      ctx,
      context: { holdId: 'h1', paymentId: 'p1' },
      userMessage: 'I paid already',
      run,
    });
    expect(stepped.workflowState).toBe(AI_WORKFLOW_STATE.PAYMENT_PENDING);
    expect(stepped.clarify).toMatch(/cannot confirm payment from a chat message/i);
    expect(sanitizeCustomerReply('Payment confirmed, your booking is confirmed', stepped.facts))
      .toMatch(/only confirmed after payment/i);
  });

  test('confirms only when the tool shows a verified appointment', async () => {
    const { run } = mockRun({
      check_payment_status: () => ({
        data: { confirmed: true, verified: true, appointment_id: 'a1', payment_id: 'p1' },
        status: 'ok',
      }),
    });
    const stepped = await advancePayment({
      ctx,
      context: { holdId: 'h1' },
      userMessage: 'did it go through?',
      run,
    });
    expect(stepped.workflowState).toBe(AI_WORKFLOW_STATE.BOOKING_CONFIRMED);
    expect(stepped.facts).toEqual({ appointmentExists: true, paymentConfirmed: true });
    expect(sanitizeCustomerReply('Your booking is confirmed for Friday', stepped.facts))
      .toBe('Your booking is confirmed for Friday');
  });

  test('clears the hold when payment reports it is no longer active', async () => {
    const { run } = mockRun({
      check_payment_status: () => ({ data: { confirmed: false }, status: 'ok' }),
      calculate_deposit: () => ({ data: { amount: 3000 }, status: 'ok' }),
      create_payment_request: () => ({ error: 'HOLD_NOT_ACTIVE', status: 'error' }),
    });
    const stepped = await advancePayment({
      ctx,
      context: { holdId: 'h1' },
      userMessage: '0796161027',
      run,
    });
    expect(stepped.context.holdId).toBeNull();
    expect(stepped.clarify).toMatch(/no longer active/i);
  });

  test('does not quote a hold that has already expired', async () => {
    const { run } = mockRun({
      check_payment_status: () => ({
        data: { confirmed: false, hold_live: false, hold_status: 'expired' },
        status: 'ok',
      }),
    });
    const stepped = await advancePayment({
      ctx,
      context: { holdId: 'h1', time: '15:00:00' },
      userMessage: 'ok clear',
      run,
    });
    expect(stepped.context.holdId).toBeNull();
    expect(stepped.context.time).toBeNull();
    expect(stepped.clarify).toMatch(/no longer active/i);
    expect(stepped.clarify).not.toMatch(/10-minute hold is in place/i);
  });
});
