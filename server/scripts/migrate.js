'use strict';



require('dotenv').config();

function applyMysqlUrl(raw) {
  if (!raw) return;
  const url = new URL(raw);
  process.env.MYSQL_HOST = process.env.MYSQL_HOST || url.hostname;
  process.env.MYSQL_PORT = process.env.MYSQL_PORT || url.port || '3306';
  if (url.username) process.env.MYSQL_USER = process.env.MYSQL_USER || decodeURIComponent(url.username);
  if (url.password) process.env.MYSQL_PASSWORD = process.env.MYSQL_PASSWORD || decodeURIComponent(url.password);
  const database = url.pathname.replace(/^\//, '');
  if (database) process.env.MYSQL_DATABASE = process.env.MYSQL_DATABASE || database;
}

applyMysqlUrl(process.env.MYSQL_URL);
const { applyMysqlSslFromUrl, mysqlSslFromEnv } = require('../src/config/mysqlSsl');
applyMysqlSslFromUrl(process.env.MYSQL_URL);

const fs   = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const MIGRATIONS_DIR = path.join(__dirname, '..', 'migrations');

async function getConnection() {
  return mysql.createConnection({
    host:     process.env.MYSQL_HOST,
    port:     parseInt(process.env.MYSQL_PORT, 10) || 3306,
    database: process.env.MYSQL_DATABASE,
    user:     process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD || '',
    ...(function sslOpts() {
      const ssl = mysqlSslFromEnv();
      return ssl ? { ssl } : {};
    }()),
    multipleStatements: true, 
  });
}

async function ensureMigrationsTable(conn) {
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      migration_name VARCHAR(255) NOT NULL,
      applied_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
      checksum       VARCHAR(64)  NOT NULL,
      CONSTRAINT pk_schema_migrations PRIMARY KEY (migration_name)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

async function getAppliedMigrations(conn) {
  const [rows] = await conn.execute(
    'SELECT migration_name FROM schema_migrations ORDER BY migration_name ASC',
  );
  return new Set(rows.map((r) => r.migration_name));
}

function getMigrationFiles() {
  // Only top-level *.sql files. Historical 001–046 live in migrations/legacy/
  // and are not applied. Fresh databases use 001_schema.sql as the baseline.
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();
}

function checksum(content) {
  const crypto = require('crypto');
  return crypto.createHash('sha256').update(content).digest('hex').substring(0, 16);
}

async function applyMigration(conn, filename) {
  const filePath = path.join(MIGRATIONS_DIR, filename);
  const sql = fs.readFileSync(filePath, 'utf8');
  const cs = checksum(sql);

  console.log(`  → Applying: ${filename}`);

  await conn.beginTransaction();
  try {
    await conn.query(sql);
    await conn.execute(
      'INSERT INTO schema_migrations (migration_name, checksum) VALUES (?, ?)',
      [filename, cs],
    );
    await conn.commit();
    console.log(`  Applied:  ${filename}`);
  } catch (err) {
    await conn.rollback();
    console.error(`  Failed:   ${filename}`);
    console.error(`    ${err.message}`);
    throw err;
  }
}

async function run() {
  const showStatus = process.argv.includes('--status');
  const conn = await getConnection();

  try {
    await ensureMigrationsTable(conn);
    const applied = await getAppliedMigrations(conn);
    const files   = getMigrationFiles();

    if (showStatus) {
      console.log('\nMigration Status:\n');
      files.forEach((f) => {
        const status = applied.has(f) ? ' applied' : 'pending';
        console.log(`  ${status}  ${f}`);
      });
      console.log();
      return;
    }

    const pending = files.filter((f) => !applied.has(f));

    if (pending.length === 0) {
      console.log('All migrations are up to date.');
      return;
    }

    console.log(`\nApplying ${pending.length} migration(s):\n`);
    for (const file of pending) {
      await applyMigration(conn, file);
    }
    console.log('\nAll migrations applied successfully.\n');
  } finally {
    await conn.end();
  }
}

run().catch((err) => {
  console.error('\nMigration runner failed:', err.message);
  process.exit(1);
});
