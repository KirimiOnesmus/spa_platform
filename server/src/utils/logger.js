'use strict';

const pino = require('pino');
const env = require('../config/env');



const REDACTED_PATHS = [

  'password',
  'passwordHash',
  'currentPassword',
  'newPassword',
  'confirmPassword',
  'pin',


  'token',
  'accessToken',
  'refreshToken',
  'idToken',
  'apiKey',
  'clientSecret',
  'totpSecret',
  'backupCodes',
  'tokenHash',


  'credentialsRef',
  'merchantSecret',
  'consumerKey',
  'consumerSecret',
  'passKey',


  'nationalId',
  'dateOfBirth',


  'req.headers.authorization',
  'req.headers["x-api-key"]',
  'req.headers.cookie',

  '*.password',
  '*.token',
  '*.secret',
  '*.apiKey',
  '*.credentialsRef',
];

const transport = env.logging.pretty
  ? pino.transport({
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'SYS:standard',
        ignore: 'pid,hostname',
      },
    })
  : undefined;

const logger = pino(
  {
    level: env.logging.level,
    redact: {
      paths: REDACTED_PATHS,
      censor: '[REDACTED]',
    },
    base: {
      env: env.node.env,
    },
    timestamp: pino.stdTimeFunctions.isoTime,
    serializers: {
      err: (err) => ({
        type: err.constructor?.name,
        message: err.message,
        // Stack only in development
        ...(env.node.isDev && { stack: err.stack }),
        code: err.code,
        statusCode: err.statusCode,
      }),
      req: (req) => ({
        method: req.method,
        url: req.url,
        // Never log query strings — may contain tokens
        path: req.url?.split('?')[0],
        remoteAddress: req.remoteAddress,
        userAgent: req.headers?.['user-agent'],
      }),
      res: (res) => ({
        statusCode: res.statusCode,
      }),
    },
  },
  transport,
);

module.exports = logger;
