'use strict';

const { createApp }       = require('./src/app');
const { checkConnection, closePool } = require('./src/config/database');
const { checkConnection: checkRedis, closeConnections: closeRedis } = require('./src/config/redis');
const { closeQueue }      = require('./src/utils/dualWrite');
const { closeTransports } = require('./src/utils/emailProvider');
const logger              = require('./src/utils/logger');
const env                 = require('./src/config/env');

let server;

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

  process.on('SIGTERM', gracefulShutdown);
  process.on('SIGINT',  gracefulShutdown);

 
  process.on('unhandledRejection', (reason) => {
    logger.fatal({ reason }, 'Unhandled promise rejection — forcing shutdown');
    gracefulShutdown(1);
  });

  process.on('uncaughtException', (err) => {
    logger.fatal({ err }, 'Uncaught exception — forcing shutdown');
    gracefulShutdown(1);
  });
}

async function gracefulShutdown(exitCode = 0) {
  logger.info('Graceful shutdown initiated...');

 if (server) {
    server.close(() => logger.info('HTTP server closed'));
  }

  
  await Promise.allSettled([
    closePool().catch((err) => logger.error({ err }, 'PostgreSQL pool close error')),
    closeRedis().catch((err) => logger.error({ err }, 'Redis close error')),
    closeQueue().catch((err) => logger.error({ err }, 'Queue close error')),
    closeTransports(),
  ]);

  logger.info('Graceful shutdown complete');
  process.exit(exitCode);
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
