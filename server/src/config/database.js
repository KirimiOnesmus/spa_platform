'use strict';

const mysql = require('mysql2/promise');
const env = require('./env');
const logger = require('../utils/logger');
const { mysqlSslFromEnv } = require('./mysqlSsl');

let pool = null;


function getPool() {
  if (pool) return pool;

  const ssl = mysqlSslFromEnv();
  pool = mysql.createPool({
    host: env.mysql.host,
    port: env.mysql.port,
    database: env.mysql.database,
    user: env.mysql.user,
    password: env.mysql.password,
    ...(ssl ? { ssl } : {}),

    // Pool sizing
    waitForConnections: true,
    connectionLimit: env.mysql.poolMax,
    queueLimit: 0,
    connectTimeout: env.mysql.connectionTimeout,

    // Security
    multipleStatements: false, 
    timezone: '+00:00',        

    // Reliability
    enableKeepAlive: true,
    keepAliveInitialDelay: 30000,
  });

  pool.on('connection', (connection) => {
    logger.debug({ connectionId: connection.threadId }, 'MySQL connection acquired');

    // Enforce strict mode at connection level
    connection.query("SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO'");
  });

  logger.info('MySQL connection pool created');
  return pool;
}


async function checkConnection() {
  const db = getPool();
  const conn = await db.getConnection();
  try {
    await conn.ping();
    logger.info('MySQL connection verified');
    return true;
  } finally {
    conn.release();
  }
}


async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
    logger.info('MySQL connection pool closed');
  }
}


async function query(sql, params = [], connection = null) {
  const executor = connection || getPool();
  const [rows] = await executor.execute(sql, params);
  return rows;
}


async function queryOne(sql, params = [], connection = null) {
  const rows = await query(sql, params, connection);
  return rows[0] || null;
}


async function withTransaction(fn) {
  const db = getPool();
  const conn = await db.getConnection();
  await conn.beginTransaction();
  try {
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = {
  getPool,
  checkConnection,
  closePool,
  query,
  queryOne,
  withTransaction,
};
