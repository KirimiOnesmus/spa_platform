'use strict';

const logger = require('../utils/logger');
const { readCredentials } = require('./clientAuthenticate');
const apiClientRequestLogRepo = require('../repositories/apiClientRequestLog.repository');
const { outcomeFromStatus } = require('../utils/apiClientRequestLog');

function apiClientRequestLog(req, res, next) {
  const credentials = readCredentials(req);
  if (!credentials?.clientKey) return next();

  const started = Date.now();
  res.on('finish', () => {
    apiClientRequestLogRepo.insert({
      clientId: req.apiClient?.clientId,
      tenantId: req.apiClient?.tenantId ?? req.tenant?.tenantId,
      clientKey: credentials.clientKey,
      method: req.method,
      path: req.path,
      query: req.query,
      statusCode: res.statusCode,
      durationMs: Date.now() - started,
      outcome: req.apiClientOutcome || outcomeFromStatus(res.statusCode),
      errorCode: req.apiClientErrorCode,
      errorMessage: req.apiClientError,
      missingScopes: req.apiClientMissingScopes,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      origin: req.headers.origin,
      requestId: req.id,
    }).catch((err) => {
      logger.debug({ err, requestId: req.id }, 'Failed to persist API client request log');
    });
  });

  return next();
}

module.exports = { apiClientRequestLog };
