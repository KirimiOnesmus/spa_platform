'use strict';



require('dotenv').config();

const db           = require('../src/config/database');
const { hashPassword }  = require('../src/utils/password');
const { generateId }    = require('../src/utils/crypto');
const logger            = require('../src/utils/logger');

const SEED_USERS = [];

async function seed() {
  logger.info('Starting development seed...');

  await db.checkConnection();

  const adminId       = generateId();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@Spa2025!Dev';
  const adminHash     = await hashPassword(adminPassword);

  await upsertUser({
    userId:       adminId,
    tenantId:     null,
    role:         'system_admin',
    name:         process.env.SEED_ADMIN_NAME || 'System Administrator',
    email:        process.env.SEED_ADMIN_EMAIL || 'admin@spa-platform.internal',
    passwordHash: adminHash,
  });

  SEED_USERS.push({
    role: 'system_admin',
    email: process.env.SEED_ADMIN_EMAIL || 'admin@spa-platform.internal',
    password: adminPassword,
  });

  // ─── Tenant 1: Glamour SPA ────────────────────────────────────────────────
  const tenant1Id = generateId();
  await upsertTenant({
    tenantId:         tenant1Id,
    name:             'Glamour SPA',
    slug:             'glamour-spa',
    status:           'active',
    subscriptionPlan: 'professional',
    defaultTimezone:  'Africa/Nairobi',
  });

  const branch1aId = generateId();
  await upsertBranch({
    branchId:  branch1aId,
    tenantId:  tenant1Id,
    name:      'Glamour SPA — Westlands',
    locationType: 'branch',
    address:   'Westlands, Nairobi',
    timezone:  'Africa/Nairobi',
  });

  const branch1bId = generateId();
  await upsertBranch({
    branchId:  branch1bId,
    tenantId:  tenant1Id,
    name:      'Glamour SPA — Karen',
    locationType: 'branch',
    address:   'Karen, Nairobi',
    timezone:  'Africa/Nairobi',
  });

  // Tenant 1 — Owner
  const { userId: owner1Id, password: owner1Pass } = await createTenantUser({
    tenantId: tenant1Id,
    role:     'owner',
    name:     'Grace Wanjiru',
    email:    'grace@glamourspa.co.ke',
  });

  // Tenant 1 — Manager (assigned to Westlands)
  const { userId: mgr1Id, password: mgr1Pass } = await createTenantUser({
    tenantId: tenant1Id,
    role:     'manager',
    name:     'John Kamau',
    email:    'john.kamau@glamourspa.co.ke',
  });
  await assignBranch(mgr1Id, tenant1Id, branch1aId);

  // Tenant 1 — Staff (assigned to Westlands)
  const { userId: staff1Id, password: staff1Pass } = await createTenantUser({
    tenantId: tenant1Id,
    role:     'staff',
    name:     'Aisha Mwende',
    email:    'aisha@glamourspa.co.ke',
  });
  await assignBranch(staff1Id, tenant1Id, branch1aId);

  SEED_USERS.push(
    { role: 'owner',   email: 'grace@glamourspa.co.ke',      password: owner1Pass, tenant: 'Glamour SPA' },
    { role: 'manager', email: 'john.kamau@glamourspa.co.ke',  password: mgr1Pass,   tenant: 'Glamour SPA' },
    { role: 'staff',   email: 'aisha@glamourspa.co.ke',       password: staff1Pass, tenant: 'Glamour SPA' },
  );

  // ─── Tenant 2: Serenity Wellness ──────────────────────────────────────────
  const tenant2Id = generateId();
  await upsertTenant({
    tenantId:         tenant2Id,
    name:             'Serenity Wellness',
    slug:             'serenity-wellness',
    status:           'active',
    subscriptionPlan: 'starter',
    defaultTimezone:  'Africa/Nairobi',
  });

  const branch2aId = generateId();
  await upsertBranch({
    branchId:  branch2aId,
    tenantId:  tenant2Id,
    name:      'Serenity Wellness — CBD',
    locationType: 'branch',
    address:   'Nairobi CBD',
    timezone:  'Africa/Nairobi',
  });

  const branch2bId = generateId();
  await upsertBranch({
    branchId:  branch2bId,
    tenantId:  tenant2Id,
    name:      'Serenity Wellness — Kilimani',
    locationType: 'branch',
    address:   'Kilimani, Nairobi',
    timezone:  'Africa/Nairobi',
  });

  // Tenant 2 — Owner
  const { userId: owner2Id, password: owner2Pass } = await createTenantUser({
    tenantId: tenant2Id,
    role:     'owner',
    name:     'Fatima Hassan',
    email:    'fatima@serenitywellness.co.ke',
  });

  // Tenant 2 — Manager
  const { userId: mgr2Id, password: mgr2Pass } = await createTenantUser({
    tenantId: tenant2Id,
    role:     'manager',
    name:     'Brian Ochieng',
    email:    'brian@serenitywellness.co.ke',
  });
  await assignBranch(mgr2Id, tenant2Id, branch2aId);

  SEED_USERS.push(
    { role: 'owner',   email: 'fatima@serenitywellness.co.ke', password: owner2Pass, tenant: 'Serenity Wellness' },
    { role: 'manager', email: 'brian@serenitywellness.co.ke',  password: mgr2Pass,   tenant: 'Serenity Wellness' },
  );

  // ─── Print Credentials ────────────────────────────────────────────────────
  console.log('\n═══════════════════════════════════════════════════════');
  console.log('  SEED CREDENTIALS — CHANGE AFTER FIRST LOGIN');
  console.log('═══════════════════════════════════════════════════════\n');

  SEED_USERS.forEach(({ role, email, password, tenant }) => {
    const tenantLabel = tenant ? `[${tenant}]` : '[PLATFORM]';
    console.log(`  ${tenantLabel} ${role.toUpperCase()}`);
    console.log(`    Email:    ${email}`);
    console.log(`    Password: ${password}\n`);
  });

  console.log('═══════════════════════════════════════════════════════\n');

  logger.info('Seed complete');
  await db.closePool();
  process.exit(0);
}



async function upsertUser({ userId, tenantId, role, name, email, passwordHash }) {
  await db.query(
    `INSERT INTO users (user_id, tenant_id, role, name, email, password_hash, status)
     VALUES (?, ?, ?, ?, ?, ?, 'active')
     ON CONFLICT (email) DO UPDATE SET
       name = EXCLUDED.name,
       password_hash = EXCLUDED.password_hash,
       status = 'active'`,
    [userId, tenantId, role, name, email, passwordHash],
  );
  logger.info({ role, email }, 'User seeded');
}

async function upsertTenant({ tenantId, name, slug, status, subscriptionPlan, defaultTimezone }) {
  await db.query(
    `INSERT INTO tenants (tenant_id, name, slug, status, subscription_plan, default_timezone)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (tenant_id) DO UPDATE SET
       name = EXCLUDED.name, status = EXCLUDED.status`,
    [tenantId, name, slug, status, subscriptionPlan, defaultTimezone],
  );
  await db.query(
    `UPDATE tenants t
        SET plan_id = p.plan_id
       FROM subscription_plans p
     WHERE p.name = t.subscription_plan AND t.tenant_id = ?`,
    [tenantId],
  ).catch(() => {});
  logger.info({ name }, 'Tenant seeded');
}

async function upsertBranch({ branchId, tenantId, name, locationType, address, timezone }) {
  await db.query(
    `INSERT INTO branches (branch_id, tenant_id, name, location_type, address, timezone)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (branch_id) DO UPDATE SET name = EXCLUDED.name`,
    [branchId, tenantId, name, locationType, address ?? null, timezone],
  );
  logger.info({ name }, 'Branch seeded');
}

async function createTenantUser({ tenantId, role, name, email }) {
  const password     = generateDevPassword(role);
  const passwordHash = await hashPassword(password);
  const userId       = generateId();

  await upsertUser({ userId, tenantId, role, name, email, passwordHash });
  return { userId, password };
}

async function assignBranch(userId, tenantId, branchId) {
  const assignmentId = generateId();
  await db.query(
    `INSERT IGNORE INTO user_branch_assignments
       (assignment_id, user_id, tenant_id, branch_id)
     VALUES (?, ?, ?, ?)`,
    [assignmentId, userId, tenantId, branchId],
  );
}

function generateDevPassword(role) {
  const base = {
    owner:    'Owner',
    manager:  'Manager',
    staff:    'Staff',
    dispatch_officer: 'Dispatch',
  }[role] ?? 'User';
  return `${base}@SpaTest2025!`;
}

seed().catch((err) => {
  logger.error({ err }, 'Seed failed');
  process.exit(1);
});
