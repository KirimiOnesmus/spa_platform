'use strict';

const db = require('../../src/config/database');
const { generateId } = require('../../src/utils/crypto');

const ids = {
  tenantA: generateId(),
  tenantB: generateId(),
  branchB: generateId(),
  userB: generateId(),
};

beforeAll(async () => {
  await db.checkConnection();
  await db.query(
    `INSERT INTO tenants (tenant_id, name, slug, status) VALUES (?, ?, ?, 'active'), (?, ?, ?, 'active')`,
    [ids.tenantA, 'Integrity Tenant A', `integrity-a-${ids.tenantA}`, ids.tenantB, 'Integrity Tenant B', `integrity-b-${ids.tenantB}`],
  );
  await db.query(
    `INSERT INTO branches (branch_id, tenant_id, name, timezone) VALUES (?, ?, 'Integrity Branch B', 'Africa/Nairobi')`,
    [ids.branchB, ids.tenantB],
  );
  await db.query(
    `INSERT INTO users (user_id, tenant_id, role, name, email, password_hash, status)
     VALUES (?, ?, 'staff', 'Integrity User B', ?, 'test-hash', 'active')`,
    [ids.userB, ids.tenantB, `integrity-${ids.userB}@test.internal`],
  );
});

afterAll(async () => {
  await db.query('DELETE FROM users WHERE user_id = ?', [ids.userB]);
  await db.query('DELETE FROM branches WHERE branch_id = ?', [ids.branchB]);
  await db.query('DELETE FROM tenants WHERE tenant_id IN (?, ?)', [ids.tenantA, ids.tenantB]);
  await db.closePool();
});

describe('database tenant integrity', () => {
  test('rejects a direct inbox message addressed across tenant boundaries', async () => {
    await expect(db.query(
      `INSERT INTO inbox_messages
         (message_id, tenant_id, audience, recipient_user_id, title, body)
       VALUES (?, ?, 'user', ?, 'Private', 'Tenant-scoped message')`,
      [generateId(), ids.tenantA, ids.userB],
    )).rejects.toMatchObject({ code: '23514' });
  });

  test('rejects a branch assignment that references another tenant user', async () => {
    await expect(db.query(
      `INSERT INTO user_branch_assignments
         (assignment_id, user_id, tenant_id, branch_id)
       VALUES (?, ?, ?, ?)`,
      [generateId(), ids.userB, ids.tenantA, ids.branchB],
    )).rejects.toMatchObject({ code: '23514' });
  });
});
