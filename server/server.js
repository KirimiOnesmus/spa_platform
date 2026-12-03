'use strict';

const { createApp }       = require('./src/app');
const { checkConnection, closePool } = require('./src/config/database');
const { checkConnection: checkRedis, closeConnections: closeRedis } = require('./src/config/redis');
const { closeQueue }      = require('./src/utils/dualWrite');
const { closeTransports } = require('./src/utils/emailProvider');
const logger              = require('./src/utils/logger');
const env                 = require('./src/config/env');

let server;
let shutdownPromise = null;
let shutdownExitCode = 0;

async function start() {
  logger.info({ env: env.node.env }, 'Starting SPA Platform API...');


  logger.info('Verifying database connections...');

  try {
    await checkConnection();
  } catch (err) {
    logger.fatal({ err }, 'PostgreSQL connection failed — cannot start');
    process.exit(1);
  }

  try {
    await checkRedis();
  } catch (err) {
    logger.fatal({ err }, 'Redis connection failed — cannot start');
    process.exit(1);
  }

  
  const app  = createApp();
  const port = env.node.port;

  server = app.listen(port, '0.0.0.0', () => {
    logger.info({ port, env: env.node.env }, `API server listening on :${port}`);
  });


  server.keepAliveTimeout = 65_000;   
  server.headersTimeout   = 66_000; 

  process.on('SIGTERM', () => gracefulShutdown(0));
  process.on('SIGINT',  () => gracefulShutdown(0));

 
  process.on('unhandledRejection', (reason) => {
    logger.fatal({ reason: describeRejection(reason) }, 'Unhandled promise rejection — forcing shutdown');
    gracefulShutdown(1);
  });

  process.on('uncaughtException', (err) => {
    logger.fatal({ err }, 'Uncaught exception — forcing shutdown');
    gracefulShutdown(1);
  });
}

async function gracefulShutdown(exitCode = 0) {
  if (shutdownPromise) {
    if (exitCode !== 0) shutdownExitCode = exitCode;
    return shutdownPromise;
  }

  shutdownExitCode = exitCode;
  shutdownPromise = (async () => {
    logger.info('Graceful shutdown initiated...');

    const closeHttpServer = server && server.listening
      ? new Promise((resolve, reject) => {
          server.close((err) => {
            if (err) return reject(err);
            logger.info('HTTP server closed');
            return resolve();
          });
        })
      : Promise.resolve();

    const results = await Promise.allSettled([
      closeHttpServer,
      closePool(),
      closeRedis(),
      closeQueue(),
      Promise.resolve().then(closeTransports),
    ]);

    for (const result of results) {
      if (result.status === 'rejected') {
        logger.error({ err: result.reason }, 'Error while closing a server resource');
        shutdownExitCode = 1;
      }
    }

    logger.info('Graceful shutdown complete');
    process.exit(shutdownExitCode);
  })().catch((err) => {
    logger.fatal({ err }, 'Graceful shutdown failed');
    process.exit(1);
  });

  return shutdownPromise;
}

function describeRejection(reason) {
  if (reason instanceof Error) return reason;
  let message;
  try {
    message = typeof reason === 'string' ? reason : JSON.stringify(reason);
  } catch {
    message = String(reason);
  }
  return { type: typeof reason, message, code: reason?.code, stack: reason?.stack };
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
