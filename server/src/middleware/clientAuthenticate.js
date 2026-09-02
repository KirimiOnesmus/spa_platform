'use strict';

const db                    = require('../config/database');
const { hashToken, safeCompare } = require('../utils/crypto');
const { unauthorized, forbidden } = require('../utils/response');
const { sanitizeScopes }    = require('../config/apiScopes');
const { TENANT_STATUS }     = require('../config/constants');
const logger                = require('../utils/logger');
const { parseOrigin }       = require('../utils/corsOrigins');

function parseScopes(value) {
  if (!value) return [];
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    return sanitizeScopes(parsed);
  } catch {
    return [];
  }
}

function readCredentials(req) {
  // Basic is the interoperable default; the dedicated headers exist because several
  // integration platforms cannot set an Authorization header on webhooks.
  const authHeader = req.headers.authorization;

  if (authHeader && authHeader.startsWith('Basic ')) {
    const decoded = Buffer.from(authHeader.slice(6).trim(), 'base64').toString('utf8');
    const separator = decoded.indexOf(':');
    if (separator === -1) return null;
    return {
      clientKey:    decoded.slice(0, separator),
      clientSecret: decoded.slice(separator + 1),
    };
  }

  const clientKey    = req.headers['x-client-key'];
  const clientSecret = req.headers['x-client-secret'];

  if (typeof clientKey === 'string' && typeof clientSecret === 'string') {
    return { clientKey, clientSecret };
  }

  return null;
}

// Authenticates a tenant API client and populates `req.apiClient`. Establishes
// tenant context the same way `requireTenantContext` does for user sessions, so
// downstream services need no special casing.
async function clientAuthenticate(req, res, next) {
  try {
    const credentials = readCredentials(req);

    if (!credentials || !credentials.clientKey || !credentials.clientSecret) {
      req.apiClientError = 'Client credentials required';
      req.apiClientErrorCode = 'UNAUTHORIZED';
      req.apiClientOutcome = 'auth_failed';
      return unauthorized(res, 'Client credentials required');
    }

    const client = await db.queryOne(
      `SELECT c.client_id, c.tenant_id, c.name, c.client_secret_hash,
              c.allowed_origins, c.scopes, c.is_active,
              t.status AS tenant_status
         FROM tenant_api_clients c
         JOIN tenants t ON t.tenant_id = c.tenant_id
        WHERE c.client_key = ?`,
      [credentials.clientKey],
    );

    // Same message for unknown key and wrong secret so the response cannot be used
    // to enumerate valid client keys.
    const presentedHash = hashToken(credentials.clientSecret);
    const secretValid = client
      ? safeCompare(presentedHash, client.client_secret_hash)
      : false;

    if (!client || !secretValid) {
      logger.warn({ clientKey: credentials.clientKey, ip: req.ip }, 'API client authentication failed');
      req.apiClientError = 'Invalid client credentials';
      req.apiClientErrorCode = 'UNAUTHORIZED';
      req.apiClientOutcome = 'auth_failed';
      return unauthorized(res, 'Invalid client credentials');
    }

    if (!client.is_active) {
      req.apiClient = { clientId: client.client_id, tenantId: client.tenant_id, name: client.name, scopes: [] };
      req.apiClientError = 'Client revoked';
      req.apiClientErrorCode = 'UNAUTHORIZED';
      req.apiClientOutcome = 'auth_failed';
      return unauthorized(res, 'Invalid client credentials');
    }

    if (client.tenant_status === TENANT_STATUS.SUSPENDED || client.tenant_status === TENANT_STATUS.CLOSED) {
      req.apiClient = { clientId: client.client_id, tenantId: client.tenant_id, name: client.name, scopes: parseScopes(client.scopes) };
      req.apiClientError = 'Tenant is not active';
      req.apiClientErrorCode = 'FORBIDDEN';
      req.apiClientOutcome = 'forbidden';
      return forbidden(res, 'Tenant is not active');
    }

    const origin = parseOrigin(req.headers.origin) || req.headers.origin;
    const allowedOrigins = parseAllowedOrigins(client.allowed_origins);
    if (origin && allowedOrigins.length > 0 && !allowedOrigins.includes(origin)) {
      logger.warn({ clientId: client.client_id, origin }, 'API client origin not allowed');
      req.apiClient = { clientId: client.client_id, tenantId: client.tenant_id, name: client.name, scopes: parseScopes(client.scopes) };
      req.apiClientError = 'Origin not allowed for this client';
      req.apiClientErrorCode = 'FORBIDDEN';
      req.apiClientOutcome = 'forbidden';
      return forbidden(res, 'Origin not allowed for this client');
    }

    req.apiClient = {
      clientId:  client.client_id,
      tenantId:  client.tenant_id,
      name:      client.name,
      scopes:    parseScopes(client.scopes),
    };

    // Mirrors the shape set by requireTenantContext.
    req.tenant = { tenantId: client.tenant_id, status: client.tenant_status };

    // Fire and forget: last-used tracking must not add latency or fail the request.
    db.query('UPDATE tenant_api_clients SET last_used_at = NOW() WHERE client_id = ?', [client.client_id])
      .catch((err) => logger.debug({ err }, 'Failed to update API client last_used_at'));

    return next();
  } catch (err) {
    logger.error({ err }, 'Client authentication middleware error');
    req.apiClientError = 'Authentication failed';
    req.apiClientErrorCode = 'UNAUTHORIZED';
    req.apiClientOutcome = 'auth_failed';
    return unauthorized(res, 'Authentication failed');
  }
}

function parseAllowedOrigins(value) {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    const list = Array.isArray(parsed) ? parsed : [];
    return [...new Set(list.map((item) => parseOrigin(item)).filter(Boolean))];
  } catch {
    return [...new Set(String(value).split(/\r?\n/).map((item) => parseOrigin(item.trim())).filter(Boolean))];
  }
}

// Route guard: requires the authenticated client to hold every listed scope.
function requireScope(...required) {
  return (req, res, next) => {
    if (!req.apiClient) {
      req.apiClientError = 'Client authentication required';
      req.apiClientErrorCode = 'UNAUTHORIZED';
      req.apiClientOutcome = 'auth_failed';
      return unauthorized(res, 'Client authentication required');
    }

    const missing = required.filter((scope) => !req.apiClient.scopes.includes(scope));
    if (missing.length > 0) {
      req.apiClientMissingScopes = missing;
      req.apiClientError = `Missing required scope: ${missing.join(', ')}`;
      req.apiClientErrorCode = 'FORBIDDEN';
      req.apiClientOutcome = 'forbidden';
      return forbidden(res, `Missing required scope: ${missing.join(', ')}`);
    }

    return next();
  };
}

module.exports = { clientAuthenticate, requireScope, readCredentials };
