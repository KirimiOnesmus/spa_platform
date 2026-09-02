'use strict';

function toPublicRef(appointmentId) {
  const hex = String(appointmentId || '').replace(/-/g, '').slice(0, 6).toUpperCase();
  return hex ? `RB-${hex}` : '';
}

function parsePublicRef(raw) {
  const value = String(raw || '').trim();
  if (!value) return null;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    return { kind: 'uuid', value: value.toLowerCase() };
  }
  const prefixed = value.match(/^RB-?([0-9a-f]{6,12})$/i);
  if (prefixed) return { kind: 'prefix', value: prefixed[1].toLowerCase() };
  if (/^[0-9a-f]{6}$/i.test(value) && /[a-f]/i.test(value)) {
    return { kind: 'prefix', value: value.toLowerCase() };
  }
  return null;
}

module.exports = { toPublicRef, parsePublicRef };
