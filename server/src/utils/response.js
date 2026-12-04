'use strict';

const { HTTP } = require('../config/constants');


function success(res, data = null, { status = HTTP.OK, meta } = {}) {
  const body = { ok: true };
  if (data !== null)      body.data = data;
  if (meta !== undefined) body.meta = meta;
  return res.status(status).json(body);
}

function created(res, data = null) {
  return success(res, data, { status: HTTP.CREATED });
}

function accepted(res, data = null) {
  return success(res, data, { status: HTTP.ACCEPTED });
}

function noContent(res) {
  return res.status(HTTP.NO_CONTENT).end();
}

function paginated(res, data, { total, page, limit, ...extraMeta }) {
  return success(res, data, {
    meta: {
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
      ...extraMeta,
    },
  });
}

function error(res, { status = HTTP.INTERNAL_SERVER_ERROR, code, message, details } = {}) {
  const body = {
    ok:    false,
    error: { code: code || 'INTERNAL_ERROR', message },
  };
  if (details) body.error.details = details;
  return res.status(status).json(body);
}

function badRequest(res, message = 'Bad request', details) {
  return error(res, {
    status: HTTP.BAD_REQUEST,
    code:   'BAD_REQUEST',
    message,
    details,
  });
}

function unauthorized(res, message = 'Authentication required') {
  return error(res, {
    status: HTTP.UNAUTHORIZED,
    code:   'UNAUTHORIZED',
    message,
  });
}

function forbidden(res, message = 'Access denied') {
  return error(res, {
    status: HTTP.FORBIDDEN,
    code:   'FORBIDDEN',
    message,
  });
}

function notFound(res, message = 'Resource not found') {
  return error(res, {
    status: HTTP.NOT_FOUND,
    code:   'NOT_FOUND',
    message,
  });
}

function conflict(res, message = 'Resource already exists') {
  return error(res, {
    status: HTTP.CONFLICT,
    code:   'CONFLICT',
    message,
  });
}

function validationError(res, details) {
  return error(res, {
    status:  HTTP.UNPROCESSABLE_ENTITY,
    code:    'VALIDATION_ERROR',
    message: 'Validation failed',
    details,
  });
}

function tooManyRequests(res, message = 'Too many requests') {
  return error(res, {
    status: HTTP.TOO_MANY_REQUESTS,
    code:   'RATE_LIMITED',
    message,
  });
}

function serviceUnavailable(res, message = 'Service temporarily unavailable') {
  return error(res, {
    status: HTTP.SERVICE_UNAVAILABLE,
    code:   'SERVICE_UNAVAILABLE',
    message,
  });
}

module.exports = {
  success,
  created,
  accepted,
  noContent,
  paginated,
  error,
  badRequest,
  unauthorized,
  forbidden,
  notFound,
  conflict,
  validationError,
  tooManyRequests,
  serviceUnavailable,
};
