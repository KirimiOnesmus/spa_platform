'use strict';

const { AI_WORKFLOW_STATE } = require('../../config/constants');
const { customerConfirmsHold } = require('./fallbackUnderstand');
const { normalizePhone } = require('../../utils/phone');

const WANTS_PAY = /\b(pay|stk|mpesa|m-pesa|deposit|prompt|lipa|send it)\b/i;
const CLAIMED_PAID = /\b(i paid|i've paid|i have paid|paid already|payment sent|nimeslip|nimepay)\b/i;

function wantsPay(text) {
  return WANTS_PAY.test(String(text || '')) || customerConfirmsHold(text);
}

function claimedPaid(text) {
  return CLAIMED_PAID.test(String(text || ''));
}

function formatKes(amount) {
  if (amount == null || !Number.isFinite(Number(amount))) return null;
  return `KES ${Number(amount).toLocaleString()}`;
}

function paymentStartCopy(result) {
  const reason = String(result?.error || result?.reason || '');
  if (reason === 'PROVIDER_NOT_CONFIGURED') {
    return 'M-Pesa is not connected on the platform yet, so I cannot send a prompt. A team member can take payment at the desk.';
  }
  if (reason === 'PAYMENT_ACCOUNT_NOT_CONFIGURED') {
    return 'This salon has not connected an M-Pesa till yet. A team member can take payment at the desk.';
  }
  if (reason === 'INVALID_PROVIDER_CONFIGURATION' || reason === 'CREDENTIALS_UNREADABLE') {
    return 'M-Pesa till details are incomplete. A team member can take payment at the desk.';
  }
  if (reason === 'SANDBOX_PHONE') {
    return 'M-Pesa is in test mode, so a prompt cannot go to a live phone. A team member can take payment at the desk.';
  }
  if (reason === 'CALLBACK_URL_NOT_PUBLIC') {
    return 'M-Pesa cannot send a prompt until the platform has a public https callback. A team member can take payment at the desk.';
  }
  if (reason === 'PAYER_PHONE_INVALID') {
    return 'That number cannot receive an M-Pesa prompt. Send it like 0712 000 000.';
  }
  if (reason === 'HOLD_NOT_ACTIVE' || reason === 'HOLD_NOT_FOUND') {
    return 'That hold is no longer active. Tell me another time and I can reserve again.';
  }
  if (reason === 'MPESA_STK_FAILED' || /daraja|stk|callback/i.test(reason)) {
    return 'Safaricom did not send the prompt. Check the number, or a team member can take payment at the desk.';
  }
  if (/Tool is not enabled/i.test(reason)) {
    return 'Payment prompts are not enabled for this salon. A team member can take payment at the desk.';
  }
  return 'I could not start the M-Pesa prompt. A team member can take payment at the desk, or we can try another number.';
}

function paymentFacts(data) {
  return {
    appointmentExists: Boolean(data?.appointment_id),
    paymentConfirmed: Boolean(data?.confirmed || data?.verified),
  };
}

async function advancePayment({ ctx, context, userMessage, run }) {
  const next = { ...context };
  const status = await run('check_payment_status', { holdId: next.holdId });
  const live = status?.data || {};
  const facts = paymentFacts(live);

  function dropHold() {
    next.holdId = null;
    next.paymentId = null;
    next.awaitingHoldConfirm = false;
    next.staffId = null;
    next.staffName = null;
    next.time = null;
  }

  const holdGone = Boolean(status?.error)
    || live.hold_live === false
    || ['expired', 'released', 'cancelled'].includes(String(live.hold_status || '').toLowerCase());
  if (holdGone && !live.verified && !live.confirmed) {
    dropHold();
    return {
      context: next,
      facts,
      clarify: 'That hold is no longer active. Tell me another time and I can reserve again.',
      workflowState: AI_WORKFLOW_STATE.TIME_SELECTED,
    };
  }

  if (live.verified) {
    next.paymentId = live.payment_id || next.paymentId;
    next.appointmentId = live.appointment_id;
    return {
      context: next,
      facts,
      clarify: 'Payment was verified in the system and the booking is confirmed.',
      workflowState: AI_WORKFLOW_STATE.BOOKING_CONFIRMED,
    };
  }

  if (live.confirmed && !live.appointment_id) {
    return {
      context: next,
      facts: { appointmentExists: false, paymentConfirmed: true },
      clarify: 'Payment is recorded. The booking is confirmed only after the appointment is created in the system.',
      workflowState: AI_WORKFLOW_STATE.PAYMENT_CONFIRMED,
    };
  }

  if (claimedPaid(userMessage) && !live.confirmed) {
    return {
      context: next,
      facts,
      clarify: 'I cannot confirm payment from a chat message. Complete the M-Pesa prompt if one was sent. I only confirm after the system verifies it.',
      workflowState: AI_WORKFLOW_STATE.PAYMENT_PENDING,
    };
  }

  const quote = await run('calculate_deposit', { holdId: next.holdId });
  const amountLabel = formatKes(quote?.data?.amount);
  const payerFromMessage = normalizePhone(userMessage);
  if (payerFromMessage) next.payerPhone = payerFromMessage;

  const phone = next.payerPhone || normalizePhone(ctx.channelIdentifier);
  if (wantsPay(userMessage) || payerFromMessage) {
    if (!phone) {
      next.missing = 'payer_phone';
      return {
        context: next,
        facts,
        clarify: 'Which M-Pesa number should receive the payment prompt? It can be different from this chat number.',
        workflowState: AI_WORKFLOW_STATE.HOLD_CREATED,
      };
    }
    const pay = await run('create_payment_request', {
      holdId: next.holdId,
      phone,
      customerName: ctx.displayName,
    });
    if (pay?.data?.payment_id) {
      next.paymentId = pay.data.payment_id;
      next.payerPhone = phone;
      const kes = formatKes(pay.data.amount) || amountLabel || 'the deposit';
      return {
        context: next,
        facts,
        clarify: `An M-Pesa prompt for ${kes} was requested. Complete it on the phone. I will only confirm after payment is verified. The hold is not a booking yet.`,
        workflowState: AI_WORKFLOW_STATE.PAYMENT_PENDING,
      };
    }
    const reason = String(pay?.error || pay?.reason || '');
    if (reason === 'HOLD_NOT_ACTIVE' || reason === 'HOLD_NOT_FOUND') {
      dropHold();
    }
    return {
      context: next,
      facts,
      clarify: paymentStartCopy(pay),
      workflowState: AI_WORKFLOW_STATE.HOLD_CREATED,
    };
  }

  return {
    context: next,
    facts,
    clarify: amountLabel
      ? `A 10-minute hold is in place. The amount to pay is ${amountLabel}. Reply pay or send the M-Pesa number for the prompt. This does not confirm the booking.`
      : 'A 10-minute hold is in place. Reply pay to request an M-Pesa prompt. This does not confirm the booking.',
    workflowState: next.paymentId ? AI_WORKFLOW_STATE.PAYMENT_PENDING : AI_WORKFLOW_STATE.HOLD_CREATED,
  };
}

module.exports = {
  advancePayment,
  wantsPay,
  claimedPaid,
};
