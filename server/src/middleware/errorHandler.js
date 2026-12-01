'use strict';

const logger = require('../utils/logger');
const { error, validationError } = require('../utils/response');
const { HTTP }  = require('../config/constants');
const env       = require('../config/env');

const ERROR_MAP = {

  ValidationError:        { status: HTTP.UNPROCESSABLE_ENTITY, code: 'VALIDATION_ERROR' },

  UnauthorizedError:      { status: HTTP.UNAUTHORIZED,  code: 'UNAUTHORIZED'   },
  JsonWebTokenError:      { status: HTTP.UNAUTHORIZED,  code: 'INVALID_TOKEN'  },
  TokenExpiredError:      { status: HTTP.UNAUTHORIZED,  code: 'TOKEN_EXPIRED'  },
  NotBeforeError:         { status: HTTP.UNAUTHORIZED,  code: 'TOKEN_NOT_VALID'},

  ConflictError:          { status: HTTP.CONFLICT,      code: 'CONFLICT'       },
  NotFoundError:          { status: HTTP.NOT_FOUND,     code: 'NOT_FOUND'      },
  ForbiddenError:         { status: HTTP.FORBIDDEN,     code: 'FORBIDDEN'      },
};


function errorHandler(err, req, res, next) {
  const requestId = req?.id ?? 'unknown';


  logger.error(
    {
      err,
      requestId,
      method:   req.method,
      path:     req.path,
      userId:   req.user?.userId,
      tenantId: req.user?.tenantId,
    },
    'Unhandled error',
  );

  
  if (err.isJoi || err.name === 'ValidationError') {
    const details = err.details?.map((d) => ({
      field:   d.path?.join('.') ?? 'unknown',
      message: d.message?.replace(/['"]/g, '') ?? 'Invalid value',
    }));
    return validationError(res, details);
  }

 
  if (err.code?.startsWith('ER_') || /^[0-9A-Z]{5}$/.test(err.code || '') || err.sqlState) {
    logger.error({ err, requestId }, 'Database error');

    if (err.code === 'ER_DUP_ENTRY' || err.code === '23505') {
      return error(res, {
        status:  HTTP.CONFLICT,
        code:    'DUPLICATE_ENTRY',
        message: 'A record with this value already exists',
      });
    }

    if (err.code === 'ER_DATA_TOO_LONG' || err.code === '22001') {
      return error(res, {
        status:  HTTP.UNPROCESSABLE_ENTITY,
        code:    'VALIDATION_ERROR',
        message: 'That image is too large. Choose a smaller photo and try again.',
      });
    }

    return error(res, {
      status:  HTTP.INTERNAL_SERVER_ERROR,
      code:    'DATABASE_ERROR',
      message: 'A database error occurred',
    });
  }

  const mapped = ERROR_MAP[err.name] || ERROR_MAP[err.constructor?.name];
  if (mapped) {
    return error(res, {
      status:  mapped.status,
      code:    mapped.code,
      message: err.message || 'An error occurred',
    });
  }

 
  if (err.statusCode && err.statusCode < 500) {
    return error(res, {
      status:  err.statusCode,
      code:    err.code   || 'APPLICATION_ERROR',
      message: err.message || 'An error occurred',
    });
  }

  if (env.node.isDev) {
    return error(res, {
      status:  HTTP.INTERNAL_SERVER_ERROR,
      code:    'INTERNAL_ERROR',
      message: err.message,
    });
  }

  return error(res, {
    status:  HTTP.INTERNAL_SERVER_ERROR,
    code:    'INTERNAL_ERROR',
    message: 'An unexpected error occurred. Please try again.',
  });
}


function notFoundHandler(req, res) {
  return error(res, {
    status:  HTTP.NOT_FOUND,
    code:    'NOT_FOUND',
    message: `Cannot ${req.method} ${req.path}`,
  });
}

module.exports = { errorHandler, notFoundHandler };
