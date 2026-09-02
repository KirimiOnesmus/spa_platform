'use strict';

/**
 * booking_holds.expires_at is a MySQL DATETIME stored in UTC (session timezone +00:00).
 * A naive "YYYY-MM-DD HH:mm:ss" string must be read as UTC, not as Nairobi local time,
 * or a 10-minute hold looks expired immediately (UTC+3).
 */
function holdExpiryMs(value) {
  if (value == null) return NaN;
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isNaN(ms) ? NaN : ms;
  }
  const text = String(value).trim();
  const naive = text.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/);
  if (naive && !/[zZ]|[+-]\d{2}:\d{2}$/.test(text)) {
    return Date.parse(`${naive[1]}T${naive[2]}Z`);
  }
  const ms = Date.parse(text);
  return Number.isNaN(ms) ? NaN : ms;
}

function isHoldLive(hold, now = Date.now()) {
  if (!hold || String(hold.status || '').toLowerCase() !== 'active') return false;
  const exp = holdExpiryMs(hold.expires_at);
  return Number.isFinite(exp) && exp > now;
}

module.exports = { holdExpiryMs, isHoldLive };
