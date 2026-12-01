'use strict';

const { Pool, types } = require('pg');
const env = require('./env');
const logger = require('../utils/logger');

let pool = null;

// MySQL returned BIGINT aggregates as numbers and JSON columns as JSON text.
types.setTypeParser(20, (value) => Number(value));
types.setTypeParser(114, (value) => value);
types.setTypeParser(3802, (value) => value);

function getPool() {
  if (!pool) {
    pool = new Pool({
      host: env.postgres.host,
      port: env.postgres.port,
      database: env.postgres.database,
      user: env.postgres.user,
      password: env.postgres.password,
      ssl: env.postgres.ssl,
      min: env.postgres.poolMin,
      max: env.postgres.poolMax,
      connectionTimeoutMillis: env.postgres.connectionTimeout,
      idleTimeoutMillis: env.postgres.idleTimeout,
      application_name: 'spa-platform',
      options: '-c timezone=UTC',
    });
    pool.on('connect', (client) => logger.debug({ processId: client.processID }, 'PostgreSQL connection acquired'));
    pool.on('error', (err) => logger.error({ err }, 'Unexpected PostgreSQL pool error'));
    logger.info('PostgreSQL connection pool created');
  }
  return pool;
}

function toPostgres(sql) {
  let index = 0;
  let result = '';
  let quote = null;
  for (let i = 0; i < sql.length; i += 1) {
    const char = sql[i];
    if (quote) {
      result += char;
      if (char === quote && sql[i + 1] === quote) result += sql[++i];
      else if (char === quote && sql[i - 1] !== '\\') quote = null;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      result += char;
    } else if (char === '`') {
      result += '"';
    } else if (char === '?') {
      result += `$${++index}`;
    } else {
      result += char;
    }
  }

  result = result
    .replace(/\bNOW\(\)/gi, 'CURRENT_TIMESTAMP')
    .replace(/CAST\((\$\d+) AS JSON\)/gi, 'CAST($1 AS JSONB)')
    .replace(/JSON_UNQUOTE\(JSON_EXTRACT\(([^,]+),\s*'\$\.([A-Za-z0-9_]+)'\)\)/gi, "($1 ->> '$2')")
    .replace(/DATE_ADD\(CURRENT_TIMESTAMP,\s*INTERVAL\s+(\d+)\s+(MINUTE|HOUR|DAY)\)/gi, "(CURRENT_TIMESTAMP + INTERVAL '$1 $2')")
    .replace(/DATE_ADD\((\$\d+),\s*INTERVAL\s+(\d+)\s+DAY\)/gi, "(($1)::date + $2)")
    .replace(/DATE_ADD\(CURRENT_TIMESTAMP,\s*INTERVAL\s+(\$\d+)\s+(MINUTE|HOUR|DAY)\)/gi, "(CURRENT_TIMESTAMP + ($1 * INTERVAL '1 $2'))")
    .replace(/DATE_SUB\(CURRENT_TIMESTAMP,\s*INTERVAL\s+(\$\d+)\s+(MINUTE|HOUR|DAY)\)/gi, "(CURRENT_TIMESTAMP - ($1 * INTERVAL '1 $2'))")
    .replace(/DATE_SUB\((\w+(?:\.\w+)?),\s*INTERVAL\s+(\$\d+)\s+(MINUTE|HOUR|DAY)\)/gi, "($1 - ($2 * INTERVAL '1 $3'))")
    .replace(/DATE_ADD\((\w+(?:\.\w+)?),\s*INTERVAL\s+(\$\d+)\s+(MINUTE|HOUR|DAY)\)/gi, "($1 + ($2 * INTERVAL '1 $3'))")
    .replace(/DATE_FORMAT\(/gi, 'TO_CHAR(');
  return result;
}

async function checkConnection() {
  await getPool().query('SELECT 1');
  logger.info('PostgreSQL connection verified');
  return true;
}

async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
    logger.info('PostgreSQL connection pool closed');
  }
}

async function query(sql, params = [], connection = null) {
  const executor = connection || getPool();
  const isSelect = /^\s*(SELECT|WITH)\b/i.test(sql);
  const ignoreDuplicates = /\bINSERT\s+IGNORE\s+INTO\b/i.test(sql);
  let statement = toPostgres(sql.replace(/\bINSERT\s+IGNORE\s+INTO\b/i, 'INSERT INTO'));
  if (ignoreDuplicates && !/\bON CONFLICT\b/i.test(statement)) statement = `${statement.trim().replace(/;$/, '')} ON CONFLICT DO NOTHING`;
  const values = [...params];
  if (/\bTO_CHAR\(/i.test(statement)) {
    for (let i = 0; i < values.length; i += 1) {
      if (typeof values[i] === 'string' && values[i].startsWith('%')) {
        values[i] = values[i].replace(/%Y/g, 'YYYY').replace(/%m/g, 'MM').replace(/%d/g, 'DD').replace(/%H/g, 'HH24').replace(/%u/g, 'IW');
      }
    }
  }
  const result = await executor.query(statement.replace(/\bTRUE\b/gi, '1').replace(/\bFALSE\b/gi, '0'), values.map((value) => (typeof value === 'boolean' ? Number(value) : value)));
  if (isSelect) return result.rows;
  return { ...result, affectedRows: result.rowCount || 0 };
}

async function queryOne(sql, params = [], connection = null) {
  const rows = await query(sql, params, connection);
  return rows[0] || null;
}

async function withTransaction(fn) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { getPool, checkConnection, closePool, query, queryOne, withTransaction, toPostgres };
