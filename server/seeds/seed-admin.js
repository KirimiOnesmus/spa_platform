'use strict';

require('dotenv').config();

const db = require('../src/config/database');
const { hashPassword } = require('../src/utils/password');
const { generateId } = require('../src/utils/crypto');
const logger = require('../src/utils/logger');

async function seedAdmin() {
  const email = String(process.env.SEED_ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  const name = String(process.env.SEED_ADMIN_NAME || 'System Administrator').trim();

  if (!email || !password) {
    console.error('Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD before running seed:admin.');
    process.exit(1);
  }
  if (password.length < 12) {
    console.error('SEED_ADMIN_PASSWORD must be at least 12 characters.');
    process.exit(1);
  }

  await db.checkConnection();
  const passwordHash = await hashPassword(password);
  const existing = await db.queryOne(
    `SELECT user_id FROM users WHERE email = ? AND role = 'system_admin' AND tenant_id IS NULL`,
    [email],
  );

  if (existing) {
    await db.query(
      `UPDATE users
          SET name = ?, password_hash = ?, status = 'active', must_change_password = 0, updated_at = NOW()
        WHERE user_id = ?`,
      [name, passwordHash, existing.user_id],
    );
    logger.info({ email }, 'System admin password updated');
  } else {
    await db.query(
      `INSERT INTO users (user_id, tenant_id, role, name, email, password_hash, status, must_change_password)
       VALUES (?, NULL, 'system_admin', ?, ?, ?, 'active', 0)`,
      [generateId(), name, email, passwordHash],
    );
    logger.info({ email }, 'System admin created');
  }

  console.log(`\nSign in at the portal as ${email}\n`);
  await db.closePool();
  process.exit(0);
}

seedAdmin().catch(async (err) => {
  logger.fatal({ err }, 'seed:admin failed');
  try { await db.closePool(); } catch { /* ignore */ }
  process.exit(1);
});
