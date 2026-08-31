'use strict';

function outcomeFromStatus(statusCode) {
  if (statusCode >= 200 && statusCode < 400) return 'success';
  if (statusCode === 401) return 'auth_failed';
  if (statusCode === 403) return 'forbidden';
  if (statusCode === 404) return 'not_found';
  if (statusCode >= 400 && statusCode < 500) return 'client_error';
  return 'error';
}

function truncate(value, max) {
  if (value == null) return null;
  const text = String(value);
  return text.length > max ? text.slice(0, max) : text;
}

function sanitizeQuery(query) {
  if (!query || typeof query !== 'object') return null;
  const blocked = new Set(['password', 'secret', 'token', 'authorization', 'clientsecret', 'client_secret']);
  const safe = {};
  for (const [key, value] of Object.entries(query)) {
    if (blocked.has(String(key).toLowerCase())) continue;
    if (value === undefined || value === null) continue;
    safe[key] = String(value);
  }
  const encoded = new URLSearchParams(safe).toString();
  return encoded ? truncate(encoded, 500) : null;
}

module.exports = { outcomeFromStatus, truncate, sanitizeQuery };
