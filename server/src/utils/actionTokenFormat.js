'use strict';

function sanitizeActionToken(raw) {
  let value = String(raw || '').trim();
  try {
    value = decodeURIComponent(value);
  } catch {
    // keep the original if it is not percent-encoded
  }
  const stripped = value.replace(/[.,;:!?)"']+$/g, '');
  if (/^[a-fA-F0-9]{64}$/.test(stripped)) return stripped.toLowerCase();
  const hexOnly = value.replace(/[^a-fA-F0-9]/g, '').toLowerCase();
  if (hexOnly.length === 64) return hexOnly;
  return stripped.toLowerCase();
}

module.exports = { sanitizeActionToken };
