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

  test('quotes the deposit after a hold and does not mint a checkout link yet', async () => {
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
    expect(calls.some((c) => c.name === 'generate_checkout_link')).toBe(false);
    expect(stepped.facts.paymentConfirmed).toBe(false);
  });

  test('sends a checkout link when the customer says pay', async () => {
    const { run, calls } = mockRun({
      check_payment_status: () => ({ data: { confirmed: false }, status: 'ok' }),
      calculate_deposit: () => ({ data: { amount: 1500 }, status: 'ok' }),
      generate_checkout_link: () => ({
        data: { checkout_url: 'https://portal.example/pay/abc', hold_id: 'h1' },
        status: 'ok',
      }),
    });
    const stepped = await advancePayment({
      ctx,
      context: { holdId: 'h1' },
      userMessage: 'pay',
      run,
    });
    expect(stepped.workflowState).toBe(AI_WORKFLOW_STATE.PAYMENT_PENDING);
    expect(calls.some((c) => c.name === 'generate_checkout_link')).toBe(true);
    expect(stepped.clarify).toMatch(/checkout link/i);
    expect(stepped.clarify).toMatch(/portal.example\/pay\/abc/);
    expect(stepped.facts.paymentConfirmed).toBe(false);
  });

  test('explains a missing customer instead of starting STK', async () => {
    const { run, calls } = mockRun({
      check_payment_status: () => ({ data: { confirmed: false }, status: 'ok' }),
      calculate_deposit: () => ({ data: { amount: 3000 }, status: 'ok' }),
      generate_checkout_link: () => ({ error: 'CUSTOMER_REQUIRED', status: 'error' }),
    });
    const stepped = await advancePayment({
      ctx,
      context: { holdId: 'h1' },
      userMessage: '0796161027',
      run,
    });
    expect(calls.some((c) => c.name === 'generate_checkout_link')).toBe(true);
    expect(stepped.clarify).toMatch(/mobile number/i);
    expect(stepped.clarify).not.toMatch(/M-Pesa prompt/i);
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

  test('clears the hold when checkout reports it is no longer active', async () => {
    const { run } = mockRun({
      check_payment_status: () => ({ data: { confirmed: false }, status: 'ok' }),
      calculate_deposit: () => ({ data: { amount: 3000 }, status: 'ok' }),
      generate_checkout_link: () => ({ error: 'HOLD_NOT_ACTIVE', status: 'error' }),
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
    expect(stepped.clarify).not.toMatch(/hold is in place/i);
  });
});
