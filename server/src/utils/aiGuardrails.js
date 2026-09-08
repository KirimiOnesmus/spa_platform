'use strict';

const SECRET_KEY = /token|secret|password|authorization|credential|apikey|access_token/i;

function redactValue(value, depth = 0) {
  if (depth > 4 || value == null) return value;
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => redactValue(item, depth + 1));
  if (typeof value !== 'object') return value;
  const out = {};
  for (const [key, nested] of Object.entries(value)) {
    out[key] = SECRET_KEY.test(key) ? '[redacted]' : redactValue(nested, depth + 1);
  }
  return out;
}

function compact(value, max = 400) {
  let text;
  try {
    text = typeof value === 'string' ? value : JSON.stringify(redactValue(value));
  } catch {
    text = String(value);
  }
  if (!text) return '';
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

function summarizeToolInput(name, args) {
  return compact({ tool: name, ...(args || {}) }, 400);
}

function summarizeToolResult(name, result) {
  if (!result) return compact({ tool: name, empty: true });
  if (result.error) return compact({ tool: name, error: result.error });
  if (Array.isArray(result.data)) {
    return compact({ tool: name, count: result.data.length, sample: result.data.slice(0, 3) });
  }
  return compact({ tool: name, ...(result.data || result) });
}

function paymentIsConfirmed(payment) {
  const status = String(payment?.status || payment?.payment_status || '').toLowerCase();
  return status === 'confirmed' || status === 'paid' || status === 'completed';
}

function appointmentIsConfirmed(appointment) {
  const status = String(appointment?.status || '').toLowerCase();
  return ['scheduled', 'confirmed', 'in_progress', 'completed'].includes(status)
    && paymentIsConfirmed(appointment.payment || { status: appointment.payment_status });
}

function looksLikeUnverifiedConfirmation(text) {
  const t = String(text || '');
  if (!/\b(booking|appointment|reservation)\b/i.test(t)) return false;
  if (!/\b(confirmed|booked|secured|complete)\b/i.test(t)) return false;
  if (/\b(hold|pending|pay|stk|deposit|10 minute|not confirmed)\b/i.test(t)) return false;
  return true;
}

function sanitizeCustomerReply(text, facts = {}) {
  const body = String(text || '').trim();
  if (!body) {
    return 'I can help with services, times, and holds. A booking is only confirmed after payment is verified.';
  }
  const allowed = Boolean(facts.appointmentExists && facts.paymentConfirmed);
  if (!allowed && looksLikeUnverifiedConfirmation(body)) {
    return 'I can hold a slot for a short window, but the booking is only confirmed after payment is verified in the system.';
  }
  if (!facts.orderPaid && looksLikeUnverifiedOrder(body)) {
    return 'I can hold stock for a short window, but that is not a paid order. I only report orders the system already has for this customer.';
  }
  return body.slice(0, 4000);
}

function looksLikeUnverifiedOrder(text) {
  const t = String(text || '');
  if (!/\b(order|sale)\b/i.test(t)) return false;
  if (!/\b(confirmed|paid|complete|placed)\b/i.test(t)) return false;
  if (/\b(not a paid|not paid|pending|hold|10 minute)\b/i.test(t)) return false;
  return true;
}

function DEFAULT_SYSTEM_PROMPT() {
  return 'You are the public salon assistant for one tenant only. Never invent services, prices, staff, slots, or payment status. Use tools for live data. A hold is not a booking. Confirm a booking only when a tool shows payment verified and an appointment exists. Payment happens on a checkout link, never as a chat prompt. If you cannot complete safely, call request_human_handoff. Never expose other tenants, credentials, or private financial reports.';
}

module.exports = {
  redactValue,
  compact,
  summarizeToolInput,
  summarizeToolResult,
  paymentIsConfirmed,
  appointmentIsConfirmed,
  looksLikeUnverifiedConfirmation,
  looksLikeUnverifiedOrder,
  sanitizeCustomerReply,
  DEFAULT_SYSTEM_PROMPT,
};
