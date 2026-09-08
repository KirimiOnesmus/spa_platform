'use strict';

function sslRequestedFromUrl(raw) {
  if (!raw) return false;
  try {
    const url = new URL(raw);
    const mode = String(url.searchParams.get('ssl-mode') || url.searchParams.get('ssl') || '').toUpperCase();
    if (url.protocol === 'mysqls:') return true;
    return ['REQUIRED', 'VERIFY_CA', 'VERIFY_IDENTITY', 'PREFERRED', 'TRUE'].includes(mode);
  } catch {
    return false;
  }
}

function applyMysqlSslFromUrl(raw) {
  if (!sslRequestedFromUrl(raw)) return;
  process.env.MYSQL_SSL = process.env.MYSQL_SSL || 'true';
  try {
    const url = new URL(raw);
    const mode = url.searchParams.get('ssl-mode');
    if (mode) process.env.MYSQL_SSL_MODE = process.env.MYSQL_SSL_MODE || mode;
  } catch {
    /* ignore */
  }
}

function mysqlSslFromEnv() {
  const mode = String(process.env.MYSQL_SSL_MODE || '').toUpperCase();
  const enabled = process.env.MYSQL_SSL === 'true'
    || process.env.MYSQL_SSL === '1'
    || ['REQUIRED', 'VERIFY_CA', 'VERIFY_IDENTITY', 'PREFERRED'].includes(mode);

  if (!enabled) return undefined;

  const ca = process.env.MYSQL_SSL_CA
    ? process.env.MYSQL_SSL_CA.replace(/\\n/g, '\n')
    : undefined;

  let rejectUnauthorized;
  if (process.env.MYSQL_SSL_REJECT_UNAUTHORIZED === 'true') rejectUnauthorized = true;
  else if (process.env.MYSQL_SSL_REJECT_UNAUTHORIZED === 'false') rejectUnauthorized = false;
  else rejectUnauthorized = Boolean(ca);

  return {
    ...(ca && { ca }),
    rejectUnauthorized,
  };
}

module.exports = { applyMysqlSslFromUrl, mysqlSslFromEnv };
