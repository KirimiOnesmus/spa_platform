'use strict';

require('dotenv').config();

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Client } = require('pg');

const MIGRATIONS_DIR = path.join(__dirname, '..', 'migrations');

function connectionConfig() {
  const rawUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  const url = rawUrl ? new URL(rawUrl) : null;
  return {
    connectionString: rawUrl || undefined,
    host: process.env.PGHOST || url?.hostname,
    port: Number(process.env.PGPORT || url?.port || 5432),
    database: process.env.PGDATABASE || decodeURIComponent(url?.pathname.slice(1) || ''),
    user: process.env.PGUSER || decodeURIComponent(url?.username || ''),
    password: process.env.PGPASSWORD || decodeURIComponent(url?.password || ''),
    ssl: (process.env.PGSSLMODE || url?.searchParams.get('sslmode')) && (process.env.PGSSLMODE || url?.searchParams.get('sslmode')) !== 'disable'
      ? {
        ...(process.env.PGSSL_CA ? { ca: process.env.PGSSL_CA.replace(/\\n/g, '\n') } : {}),
        rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED !== 'false',
      }
      : undefined,
  };
}

async function ensureMigrationsTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      migration_name VARCHAR(255) PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      checksum VARCHAR(64) NOT NULL
    )
  `);
}

async function getAppliedMigrations(client) {
  const { rows } = await client.query('SELECT migration_name FROM schema_migrations ORDER BY migration_name ASC');
  return new Set(rows.map((row) => row.migration_name));
}

function getMigrationFiles() {
  // Historical 002 and 003 migrations are MySQL-only and are not run here.
  // Their PostgreSQL equivalents are included in the baseline and current
  // additive migrations (including 006_subscription_plans.sql).
  return fs.readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith('.sql') && !['002_ai_assistant.sql', '003_branch_public_profile.sql'].includes(file))
    .sort();
}

function checksum(content) {
  return crypto.createHash('sha256').update(content).digest('hex').slice(0, 16);
}

async function applyMigration(client, filename) {
  const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, filename), 'utf8');
  console.log(`  → Applying: ${filename}`);
  await client.query('BEGIN');
  try {
    await client.query(sql);
    await client.query(
      'INSERT INTO schema_migrations (migration_name, checksum) VALUES ($1, $2)',
      [filename, checksum(sql)],
    );
    await client.query('COMMIT');
    console.log(`  Applied:  ${filename}`);
  } catch (err) {
    await client.query('ROLLBACK');
    const line = err.position ? sql.slice(0, Number(err.position) - 1).split('\n').length : null;
    console.error(`  Failed:   ${filename}${line ? `:${line}` : ''}\n    ${err.message}`);
    throw err;
  }
}

async function run() {
  const client = new Client(connectionConfig());
  await client.connect();
  try {
    await ensureMigrationsTable(client);
    const applied = await getAppliedMigrations(client);
    const files = getMigrationFiles();
    if (process.argv.includes('--status')) {
      console.log('\nMigration Status:\n');
      files.forEach((file) => console.log(`  ${applied.has(file) ? 'applied' : 'pending'}  ${file}`));
      return;
    }
    const pending = files.filter((file) => !applied.has(file));
    if (!pending.length) {
      console.log('All migrations are up to date.');
      return;
    }
    console.log(`\nApplying ${pending.length} migration(s):\n`);
    for (const file of pending) await applyMigration(client, file);
    console.log('\nAll migrations applied successfully.\n');
  } finally {
    await client.end();
  }
}

run().catch((err) => {
  console.error('\nMigration runner failed:', err.message);
  process.exit(1);
});
