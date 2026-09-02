'use strict';

const env = require('../config/env');
const tenantSettingRepo = require('../repositories/tenantSetting.repository');
const logger = require('./logger');

function parseOrigin(value) {
  try {
    const url = new URL(String(value || '').trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.origin;
  } catch {
    return null;
  }
}

const cache = { at: 0, origins: new Set() };

function invalidateWebsiteOriginCache() {
  cache.at = 0;
}

async function loadWebsiteOrigins() {
  if (Date.now() - cache.at < 15_000) return cache.origins;
  try {
    const values = await tenantSettingRepo.listValuesByKey('website_origin');
    cache.origins = new Set(values.map(parseOrigin).filter(Boolean));
    cache.at = Date.now();
  } catch (err) {
    logger.debug({ err }, 'Could not load website CORS origins');
  }
  return cache.origins;
}

async function isAllowedOrigin(origin) {
  if (!origin) return true;
  if (env.cors.allowedOrigins.includes(origin)) return true;
  if (env.node.isDev) {
    try {
      const { hostname } = new URL(origin);
      if (hostname === 'localhost' || hostname === '127.0.0.1') return true;
    } catch {
      // Fall through.
    }
  }
  const extra = await loadWebsiteOrigins();
  return extra.has(origin);
}

module.exports = {
  parseOrigin,
  isAllowedOrigin,
  invalidateWebsiteOriginCache,
};
