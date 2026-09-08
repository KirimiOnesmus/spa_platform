'use strict';

const aiConfig = require('../../config/ai');
const { AI_WORKFLOW_STATE } = require('../../config/constants');
const { customerConfirmsHold } = require('./fallbackUnderstand');
const { normalizePhone } = require('../../utils/phone');

const WANTS_PAY = /\b(pay|stk|mpesa|m-pesa|deposit|prompt|lipa|send it|checkout|link)\b/i;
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

function checkoutStartCopy(result) {
  const reason = String(result?.error || result?.reason || '');
  if (reason === 'HOLD_NOT_ACTIVE' || reason === 'HOLD_NOT_FOUND') {
    return 'That hold is no longer active. Tell me another time and I can reserve again.';
  }
  if (reason === 'CUSTOMER_REQUIRED') {
    return 'I need a mobile number on this chat before I can send a checkout link.';
  }
  if (/Tool is not enabled/i.test(reason)) {
    return 'Checkout links are not enabled for this salon. A team member can take payment at the desk.';
  }
  return 'I could not create a checkout link. A team member can take payment at the desk.';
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
    next.checkoutUrl = null;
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
      clarify: 'I cannot confirm payment from a chat message. Open the checkout link if one was sent. I only confirm after the system verifies it.',
      workflowState: AI_WORKFLOW_STATE.PAYMENT_PENDING,
    };
  }

  const quote = await run('calculate_deposit', { holdId: next.holdId });
  const amountLabel = formatKes(quote?.data?.amount);
  const payerFromMessage = normalizePhone(userMessage);
  if (payerFromMessage) next.payerPhone = payerFromMessage;

  if (wantsPay(userMessage) || payerFromMessage) {
    const pay = await run('generate_checkout_link', {
      holdId: next.holdId,
      phone: next.payerPhone || ctx.channelIdentifier,
      customerName: ctx.displayName,
    });
    if (pay?.data?.checkout_url) {
      next.checkoutUrl = pay.data.checkout_url;
      const kes = amountLabel || 'the amount due';
      return {
        context: next,
        facts,
        clarify: `Pay ${kes} using this checkout link\n${pay.data.checkout_url}\n\nTap the link to open the payment page. I will only confirm after payment is verified. The hold is not a booking yet.`,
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
      clarify: checkoutStartCopy(pay),
      workflowState: AI_WORKFLOW_STATE.HOLD_CREATED,
    };
  }

  const minutes = aiConfig.draftExpiryMinutes;
  return {
    context: next,
    facts,
    clarify: amountLabel
      ? `A ${minutes}-minute hold is in place. The amount to pay is ${amountLabel}. Reply pay and I will send a checkout link. This does not confirm the booking.`
      : `A ${minutes}-minute hold is in place. Reply pay and I will send a checkout link. This does not confirm the booking.`,
    workflowState: next.checkoutUrl || next.paymentId ? AI_WORKFLOW_STATE.PAYMENT_PENDING : AI_WORKFLOW_STATE.HOLD_CREATED,
  };
}

module.exports = {
  advancePayment,
  wantsPay,
  claimedPaid,
};
