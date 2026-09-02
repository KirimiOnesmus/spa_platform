'use strict';

const { normalizePhone } = require('./phone');
const { CONVERSATION_MODE } = require('../config/constants');

function whatsappDigits(phone) {
  const normalised = normalizePhone(phone);
  if (!normalised) return null;
  return normalised.replace(/^\+/, '');
}

function wantsHumanHandoff(text) {
  const t = String(text || '').toLowerCase();
  if (!t.trim()) return false;
  return (
    /\b(human|agent|staff|manager|person|someone|operator)\b/.test(t)
    || /talk to (a |the )?(human|person|someone|staff|agent)/.test(t)
    || /real person/.test(t)
  );
}

function cannedWelcome(tenantName) {
  const name = String(tenantName || 'the salon').trim() || 'the salon';
  return `Thanks for messaging ${name}. This chat is connected to the salon. We do not confirm bookings or payments here until they are verified in the system. A team member will reply, or type "staff" if you need a person now.`;
}

function cannedHandoffAck() {
  return 'A team member will take this chat. We still only confirm bookings after they are recorded and paid in the system.';
}

function shouldAutoReply(mode) {
  return mode === CONVERSATION_MODE.AI_ACTIVE;
}

function extractWhatsAppMessages(body) {
  const out = [];
  if (!body || typeof body !== 'object') return out;

  for (const entry of body.entry || []) {
    for (const change of entry.changes || []) {
      const value = change.value || {};
      const phoneNumberId = value.metadata?.phone_number_id || null;
      const contacts = Array.isArray(value.contacts) ? value.contacts : [];
      for (const msg of value.messages || []) {
        if (!msg || !msg.from || !msg.id) continue;
        const contact = contacts.find((c) => c.wa_id === msg.from);
        const text = msg.type === 'text'
          ? String(msg.text?.body || '').trim()
          : `[${msg.type || 'message'} received]`;
        if (!text) continue;
        out.push({
          phoneNumberId,
          from: String(msg.from),
          providerMessageId: String(msg.id),
          type: msg.type || 'text',
          text,
          profileName: contact?.profile?.name || null,
        });
      }
    }
  }
  return out;
}

module.exports = {
  whatsappDigits,
  wantsHumanHandoff,
  cannedWelcome,
  cannedHandoffAck,
  shouldAutoReply,
  extractWhatsAppMessages,
};
