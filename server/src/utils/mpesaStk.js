'use strict';

const { normalizePhone } = require('./phone');

const SANDBOX_TEST_MSISDN = new Set([
  '254708374149',
]);

function toMsisdn(phone) {
  const normalised = normalizePhone(phone);
  const digits = String(normalised || phone || '').replace(/\D/g, '');
  if (/^254[17]\d{8}$/.test(digits)) return digits;
  if (/^0[17]\d{8}$/.test(digits)) return `254${digits.slice(1)}`;
  if (/^[17]\d{8}$/.test(digits)) return `254${digits}`;
  return null;
}

function isSandboxTestMsisdn(msisdn) {
  return SANDBOX_TEST_MSISDN.has(String(msisdn || ''));
}

function darajaTimestamp(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const pick = (type) => parts.find((part) => part.type === type)?.value || '';
  return `${pick('year')}${pick('month')}${pick('day')}${pick('hour')}${pick('minute')}${pick('second')}`;
}

function isPublicHttpsCallback(url) {
  try {
    const parsed = new URL(String(url || ''));
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.local')) {
      return false;
    }
    return Boolean(parsed.pathname);
  } catch {
    return false;
  }
}

module.exports = {
  SANDBOX_TEST_MSISDN,
  toMsisdn,
  isSandboxTestMsisdn,
  darajaTimestamp,
  isPublicHttpsCallback,
};
