'use strict';

const { AI_PLATFORM_TOOLS, AI_BLOCKED_TOOLS } = require('../../config/constants');

const PLATFORM = new Set(AI_PLATFORM_TOOLS);
const BLOCKED = new Set(AI_BLOCKED_TOOLS);
const TENANT_KEYS = new Set(['tenant_id', 'tenantId', 'tenant', 'tenant_slug']);

function isPlatformTool(name) {
  return PLATFORM.has(name);
}

function isBlockedTool(name) {
  return BLOCKED.has(name) || !PLATFORM.has(name);
}

function stripUntrustedScope(args = {}) {
  const clean = { ...(args || {}) };
  for (const key of TENANT_KEYS) delete clean[key];
  return clean;
}

module.exports = {
  isPlatformTool,
  isBlockedTool,
  stripUntrustedScope,
};
