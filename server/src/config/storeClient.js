'use strict';

const http          = require('http');
const { STORE_SYNC } = require('../config/constants');
const logger         = require('../utils/logger');

const PROXY_SECRET = process.env.STORE_PROXY_SECRET;
const BASE_URL     = `http://${STORE_SYNC.PROXY_HOST}:${STORE_SYNC.PROXY_PORT}`;

function request(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const payload    = body ? JSON.stringify(body) : null;
    const options = {
      hostname: STORE_SYNC.PROXY_HOST,
      port:     STORE_SYNC.PROXY_PORT,
      path,
      method,
      headers: {
        'Content-Type':  'application/json',
        'x-proxy-token': PROXY_SECRET,
        ...(payload && { 'Content-Length': Buffer.byteLength(payload) }),
      },
      timeout: 8000,
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          if (res.statusCode >= 400) {
            return reject(Object.assign(new Error(parsed.error || 'Proxy error'), {
              statusCode: res.statusCode,
            }));
          }
          resolve(parsed);
        } catch {
          reject(new Error('Invalid proxy response'));
        }
      });
    });

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Proxy request timeout'));
    });

    if (payload) req.write(payload);
    req.end();
  });
}

async function proxyWrite({ collection, operation, payload, primaryKey }) {
  return request('POST', '/proxy/v1/write', {
    collection,
    operation,
    payload,
    primaryKey,
  });
}


async function proxyRead(collection, { tenantId, page = 1, limit = 20 } = {}) {
  const params = new URLSearchParams({ page, limit });
  if (tenantId) params.set('tenantId', tenantId);
  return request('GET', `/proxy/v1/read/${collection}?${params.toString()}`);
}


async function proxyHealth() {
  try {
    return await request('GET', '/proxy/v1/health');
  } catch (err) {
    logger.warn({ err }, 'Secondary store health check failed');
    return { status: 'unreachable', storeReady: false, error: err.message };
  }
}

module.exports = { proxyWrite, proxyRead, proxyHealth };
