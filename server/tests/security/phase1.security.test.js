'use strict';



const request = require('supertest');
const { createApp } = require('../../src/app');
const db        = require('../../src/config/database');
const { hashPassword }  = require('../../src/utils/password');
const { generateId }    = require('../../src/utils/crypto');

let app;


const fixtures = {};

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  app = createApp();

  await db.checkConnection();
  await setupFixtures();
});

afterAll(async () => {
  await teardownFixtures();
  await db.closePool();
});

async function setupFixtures() {
  const hash = await hashPassword('TestPass@2025!');

  // Tenant A
  fixtures.tenantA = generateId();
  await db.query(
    `INSERT INTO tenants (tenant_id, name, slug, status) VALUES (?, 'Tenant A', 'tenant-a-test', 'active')`,
    [fixtures.tenantA],
  );

  fixtures.branchA = generateId();
  await db.query(
    `INSERT INTO branches (branch_id, tenant_id, name, timezone) VALUES (?, ?, 'Branch A1', 'Africa/Nairobi')`,
    [fixtures.branchA, fixtures.tenantA],
  );

  fixtures.branchA2 = generateId();
  await db.query(
    `INSERT INTO branches (branch_id, tenant_id, name, timezone) VALUES (?, ?, 'Branch A2', 'Africa/Nairobi')`,
    [fixtures.branchA2, fixtures.tenantA],
  );

  // Tenant A Owner
  fixtures.ownerA = generateId();
  await db.query(
    `INSERT INTO users (user_id, tenant_id, role, name, email, password_hash, status)
     VALUES (?, ?, 'owner', 'Owner A', 'owner-a@test.internal', ?, 'active')`,
    [fixtures.ownerA, fixtures.tenantA, hash],
  );


  fixtures.staffA = generateId();
  await db.query(
    `INSERT INTO users (user_id, tenant_id, role, name, email, password_hash, status)
     VALUES (?, ?, 'staff', 'Staff A', 'staff-a@test.internal', ?, 'active')`,
    [fixtures.staffA, fixtures.tenantA, hash],
  );
  const uba = generateId();
  await db.query(
    `INSERT INTO user_branch_assignments (assignment_id, user_id, tenant_id, branch_id) VALUES (?, ?, ?, ?)`,
    [uba, fixtures.staffA, fixtures.tenantA, fixtures.branchA],
  );


  fixtures.tenantB = generateId();
  await db.query(
    `INSERT INTO tenants (tenant_id, name, slug, status) VALUES (?, 'Tenant B', 'tenant-b-test', 'active')`,
    [fixtures.tenantB],
  );

  fixtures.branchB = generateId();
  await db.query(
    `INSERT INTO branches (branch_id, tenant_id, name, timezone) VALUES (?, ?, 'Branch B1', 'Africa/Nairobi')`,
    [fixtures.branchB, fixtures.tenantB],
  );


  fixtures.ownerB = generateId();
  await db.query(
    `INSERT INTO users (user_id, tenant_id, role, name, email, password_hash, status)
     VALUES (?, ?, 'owner', 'Owner B', 'owner-b@test.internal', ?, 'active')`,
    [fixtures.ownerB, fixtures.tenantB, hash],
  );
}

async function teardownFixtures() {

  const ids = Object.values(fixtures);
  if (!ids.length) return;

  await db.query(`DELETE FROM user_branch_assignments WHERE user_id IN (?, ?, ?)`,
    [fixtures.staffA, fixtures.ownerA, fixtures.ownerB].filter(Boolean));
  await db.query(`DELETE FROM refresh_tokens WHERE user_id IN (?, ?, ?)`,
    [fixtures.staffA, fixtures.ownerA, fixtures.ownerB].filter(Boolean));
  await db.query(`DELETE FROM users WHERE email LIKE '%@test.internal'`);
  await db.query(`DELETE FROM branches WHERE tenant_id IN (?, ?)`,
    [fixtures.tenantA, fixtures.tenantB].filter(Boolean));
  await db.query(`DELETE FROM tenants WHERE slug IN ('tenant-a-test', 'tenant-b-test')`);
}


async function loginAs(email) {
  const res = await request(app)
    .post('/api/v1/auth/login')
    .send({ email, password: 'TestPass@2025!' });

  expect(res.status).toBe(200);
  expect(res.body.data.accessToken).toBeDefined();
  return res.body.data.accessToken;
}

describe('Tenant Isolation', () => {
  test('Owner A cannot list Tenant B branches', async () => {
    const token = await loginAs('owner-a@test.internal');

    const res = await request(app)
      .get(`/api/v1/branches`)
      .set('Authorization', `Bearer ${token}`);

   
    expect(res.status).toBe(200);
    const branchIds = res.body.data.map((b) => b.branch_id);
    expect(branchIds).not.toContain(fixtures.branchB);
  });

  test('Owner A cannot access Tenant B branch by ID', async () => {
    const token = await loginAs('owner-a@test.internal');

    const res = await request(app)
      .get(`/api/v1/branches/${fixtures.branchB}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
  });

  test('Tenant B owner cannot see Tenant A users', async () => {
    const token = await loginAs('owner-b@test.internal');

    const res = await request(app)
      .get(`/api/v1/users`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    const emails = res.body.data.map((u) => u.email);
    expect(emails).not.toContain('owner-a@test.internal');
    expect(emails).not.toContain('staff-a@test.internal');
  });
});


describe('RBAC Enforcement', () => {
  test('Staff cannot access platform admin routes', async () => {
    const token = await loginAs('staff-a@test.internal');

    const res = await request(app)
      .get('/api/v1/platform/tenants')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
  });

  test('Staff cannot create users', async () => {
    const token = await loginAs('staff-a@test.internal');

    const res = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Hack User', email: 'hack@test.internal', role: 'staff', password: 'Test@2025!' });

    expect(res.status).toBe(403);
  });

  test('Unauthenticated request is rejected', async () => {
    const res = await request(app).get('/api/v1/users');
    expect(res.status).toBe(401);
  });

  test('Tampered token is rejected', async () => {
    const res = await request(app)
      .get('/api/v1/users')
      .set('Authorization', 'Bearer eyJhbGciOiJSUzI1NiJ9.tampered.signature');

    expect(res.status).toBe(401);
  });
});


describe('Branch Scope Enforcement', () => {
  test('Staff A cannot access Branch A2 (not assigned)', async () => {
    const token = await loginAs('staff-a@test.internal');

    const res = await request(app)
      .get(`/api/v1/branches/${fixtures.branchA2}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
  });

  test('Staff A can access Branch A (assigned)', async () => {
    const token = await loginAs('staff-a@test.internal');

    const res = await request(app)
      .get(`/api/v1/branches/${fixtures.branchA}`)
      .set('Authorization', `Bearer ${token}`);

    
    expect([200, 404]).toContain(res.status);
    expect(res.status).not.toBe(403);
  });

  test('Owner A can access both branches in their tenant', async () => {
    const token = await loginAs('owner-a@test.internal');

    const [r1, r2] = await Promise.all([
      request(app).get(`/api/v1/branches/${fixtures.branchA}`).set('Authorization', `Bearer ${token}`),
      request(app).get(`/api/v1/branches/${fixtures.branchA2}`).set('Authorization', `Bearer ${token}`),
    ]);

    expect([200, 404]).toContain(r1.status);
    expect([200, 404]).toContain(r2.status);
    expect(r1.status).not.toBe(403);
    expect(r2.status).not.toBe(403);
  });
});


describe('Refresh Token Security', () => {
  test('Reusing a rotated refresh token invalidates the entire family', async () => {

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'owner-a@test.internal', password: 'TestPass@2025!' });

    const initialRefreshToken = loginRes.body.data.refreshToken;


    const rotation1 = await request(app)
      .post('/api/v1/auth/token/refresh')
      .send({ refreshToken: initialRefreshToken });

    expect(rotation1.status).toBe(200);

    const rotation2 = await request(app)
      .post('/api/v1/auth/token/refresh')
      .send({ refreshToken: initialRefreshToken });

    expect(rotation2.status).toBe(401);
    expect(rotation2.body.error.code).toBe('UNAUTHORIZED');

    const rotation3 = await request(app)
      .post('/api/v1/auth/token/refresh')
      .send({ refreshToken: rotation1.body.data.refreshToken });

    expect(rotation3.status).toBe(401);
  });

  test('Expired refresh token is rejected', async () => {

    const { hashToken, generateToken } = require('../../src/utils/crypto');
    const rawToken = generateToken(32);
    const hash     = hashToken(rawToken);
    const pastDate = new Date(Date.now() - 1000);

    await db.query(
      `INSERT INTO refresh_tokens
         (token_id, user_id, tenant_id, token_hash, family_id, expires_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [generateId(), fixtures.ownerA, fixtures.tenantA, hash, generateId(), pastDate],
    );

    const res = await request(app)
      .post('/api/v1/auth/token/refresh')
      .send({ refreshToken: rawToken });

    expect(res.status).toBe(401);
  });
});


describe('Account Lockout', () => {
  test('Account locks after 5 failed login attempts', async () => {
   
    const lockTestId = generateId();
    const hash = await hashPassword('Correct@Pass2025!');
    await db.query(
      `INSERT INTO users (user_id, tenant_id, role, name, email, password_hash, status)
       VALUES (?, ?, 'staff', 'Lockout Test', 'lockout@test.internal', ?, 'active')`,
      [lockTestId, fixtures.tenantA, hash],
    );

 
    await db.query(
      `INSERT INTO user_branch_assignments (assignment_id, user_id, tenant_id, branch_id) VALUES (?, ?, ?, ?)`,
      [generateId(), lockTestId, fixtures.tenantA, fixtures.branchA],
    );

  
    for (let i = 0; i < 5; i++) {
      await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'lockout@test.internal', password: 'WrongPassword!' });
    }

   
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'lockout@test.internal', password: 'Correct@Pass2025!' });

    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('ACCOUNT_LOCKED');


    await db.query(`DELETE FROM user_branch_assignments WHERE user_id = ?`, [lockTestId]);
    await db.query(`DELETE FROM users WHERE user_id = ?`, [lockTestId]);
  });
});


describe('Input Validation', () => {
  test('Login rejects missing email', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ password: 'SomePass@2025!' });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('Login rejects SQL injection in email field', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: "' OR '1'='1", password: 'anything' });

    expect(res.status).toBe(422);
  });

  test('Oversized payload is rejected', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'a'.repeat(10000) + '@test.com', password: 'SomePass@2025!' });

    expect([413, 422]).toContain(res.status);
  });
});
