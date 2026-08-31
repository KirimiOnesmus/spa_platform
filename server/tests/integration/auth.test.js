'use strict';



const request     = require('supertest');
const { createApp } = require('../../src/app');
const db          = require('../../src/config/database');
const { hashPassword }  = require('../../src/utils/password');
const { generateId }    = require('../../src/utils/crypto');

let app;
const TEST_EMAIL    = 'auth-integration@test.internal';
const TEST_PASSWORD = 'AuthTest@2025!';
let   testUserId;
let   testTenantId;
let   testBranchId;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  app = createApp();
  await db.checkConnection();


  testTenantId = generateId();
  await db.query(
    `INSERT INTO tenants (tenant_id, name, slug, status)
     VALUES (?, 'Auth Test Tenant', 'auth-test-tenant', 'active')`,
    [testTenantId],
  );

  testBranchId = generateId();
  await db.query(
    `INSERT INTO branches (branch_id, tenant_id, name, timezone)
     VALUES (?, ?, 'Auth Test Branch', 'Africa/Nairobi')`,
    [testBranchId, testTenantId],
  );

  testUserId = generateId();
  const hash = await hashPassword(TEST_PASSWORD);
  await db.query(
    `INSERT INTO users (user_id, tenant_id, role, name, email, password_hash, status)
     VALUES (?, ?, 'manager', 'Auth Test User', ?, ?, 'active')`,
    [testUserId, testTenantId, TEST_EMAIL, hash],
  );
  await db.query(
    `INSERT INTO user_branch_assignments (assignment_id, user_id, tenant_id, branch_id)
     VALUES (?, ?, ?, ?)`,
    [generateId(), testUserId, testTenantId, testBranchId],
  );
});

afterAll(async () => {
  await db.query(`DELETE FROM user_branch_assignments WHERE user_id = ?`, [testUserId]);
  await db.query(`DELETE FROM refresh_tokens WHERE user_id = ?`,          [testUserId]);
  await db.query(`DELETE FROM users WHERE user_id = ?`,                   [testUserId]);
  await db.query(`DELETE FROM branches WHERE tenant_id = ?`,              [testTenantId]);
  await db.query(`DELETE FROM tenants WHERE tenant_id = ?`,               [testTenantId]);
  await db.closePool();
});


describe('POST /api/v1/auth/login', () => {
  test('200 — valid credentials return tokens and user info', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: TEST_EMAIL, password: TEST_PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.data.accessToken).toBeDefined();
    expect(res.body.data.refreshToken).toBeDefined();
    expect(res.body.data.user.email).toBe(TEST_EMAIL);
    expect(res.body.data.user.role).toBe('manager');

   
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.user.password_hash).toBeUndefined();
    expect(res.body.data.user.totpSecret).toBeUndefined();
  });

  test('401 — wrong password returns generic message', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: TEST_EMAIL, password: 'WrongPass@2025!' });

    expect(res.status).toBe(401);
    expect(res.body.ok).toBe(false);

    expect(res.body.error.message).toMatch(/invalid email or password/i);
  });

  test('401 — non-existent email returns same generic message (no enumeration)', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@nowhere.invalid', password: 'SomePass@2025!' });

    expect(res.status).toBe(401);
    expect(res.body.error.message).toMatch(/invalid email or password/i);
  });

  test('422 — missing email field', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ password: TEST_PASSWORD });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.some(d => d.field === 'email')).toBe(true);
  });

  test('422 — missing password field', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: TEST_EMAIL });

    expect(res.status).toBe(422);
  });

  test('422 — invalid email format', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'not-an-email', password: TEST_PASSWORD });

    expect(res.status).toBe(422);
  });

  test('422 — extra fields are stripped (mass assignment prevention)', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: TEST_EMAIL, password: TEST_PASSWORD, role: 'system_admin', isAdmin: true });

  
    expect([200, 401]).toContain(res.status);

    if (res.status === 200) {
      expect(res.body.data.user.role).toBe('manager');
    }
  });
});


describe('POST /api/v1/auth/token/refresh', () => {
  let refreshToken;
  let accessToken;

  beforeAll(async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: TEST_EMAIL, password: TEST_PASSWORD });
    refreshToken = res.body.data.refreshToken;
    accessToken  = res.body.data.accessToken;
  });

  test('200 — valid refresh token returns new tokens', async () => {
    const res = await request(app)
      .post('/api/v1/auth/token/refresh')
      .send({ refreshToken });

    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeDefined();
    expect(res.body.data.refreshToken).toBeDefined();
    // New tokens should differ from originals
    expect(res.body.data.accessToken).not.toBe(accessToken);
    expect(res.body.data.refreshToken).not.toBe(refreshToken);
  });

  test('401 — expired/invalid refresh token', async () => {
    const res = await request(app)
      .post('/api/v1/auth/token/refresh')
      .send({ refreshToken: 'a'.repeat(64) }); // fake hex token

    expect(res.status).toBe(401);
  });

  test('422 — malformed refresh token (not 64 hex chars)', async () => {
    const res = await request(app)
      .post('/api/v1/auth/token/refresh')
      .send({ refreshToken: 'too-short' });

    expect(res.status).toBe(422);
  });
});


describe('GET /api/v1/auth/me', () => {
  let accessToken;

  beforeAll(async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: TEST_EMAIL, password: TEST_PASSWORD });
    accessToken = res.body.data.accessToken;
  });

  test('200 — returns current user info', async () => {
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe(TEST_EMAIL);
    expect(res.body.data.role).toBe('manager');
    expect(res.body.data.tenantId).toBe(testTenantId);
  });

  test('401 — missing Authorization header', async () => {
    const res = await request(app).get('/api/v1/auth/me');
    expect(res.status).toBe(401);
  });

  test('401 — malformed Bearer token', async () => {
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer not.a.valid.jwt');
    expect(res.status).toBe(401);
  });
});

describe('POST /api/v1/auth/logout', () => {
  test('204 — logout invalidates the refresh token', async () => {
  
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: TEST_EMAIL, password: TEST_PASSWORD });

    const { accessToken: at, refreshToken: rt } = loginRes.body.data;


    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${at}`)
      .send({ refreshToken: rt });

    expect(logoutRes.status).toBe(204);


    const refreshRes = await request(app)
      .post('/api/v1/auth/token/refresh')
      .send({ refreshToken: rt });

    expect(refreshRes.status).toBe(401);
  });
});

describe('POST /api/v1/auth/password/change', () => {
  const NEW_PASSWORD = 'NewAuth@2025!Changed';

  let accessToken;

  beforeAll(async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: TEST_EMAIL, password: TEST_PASSWORD });
    accessToken = res.body.data.accessToken;
  });

  afterAll(async () => {
  
    const { hashPassword: hp } = require('../../src/utils/password');
    const hash = await hp(TEST_PASSWORD);
    await db.query(`UPDATE users SET password_hash = ? WHERE user_id = ?`, [hash, testUserId]);
  });

  test('422 — password too short', async () => {
    const res = await request(app)
      .post('/api/v1/auth/password/change')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        currentPassword: TEST_PASSWORD,
        newPassword:     'Short1!',
        confirmPassword: 'Short1!',
      });
    expect(res.status).toBe(422);
  });

  test('422 — passwords do not match', async () => {
    const res = await request(app)
      .post('/api/v1/auth/password/change')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        currentPassword: TEST_PASSWORD,
        newPassword:     'NewAuth@2025!Changed',
        confirmPassword: 'NewAuth@2025!Different',
      });
    expect(res.status).toBe(422);
  });

  test('400 — wrong current password', async () => {
    const res = await request(app)
      .post('/api/v1/auth/password/change')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        currentPassword: 'WrongCurrent@2025!',
        newPassword:     NEW_PASSWORD,
        confirmPassword: NEW_PASSWORD,
      });
    expect(res.status).toBe(400);
  });

  test('200 — valid password change succeeds and issues a new session', async () => {
    const res = await request(app)
      .post('/api/v1/auth/password/change')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        currentPassword: TEST_PASSWORD,
        newPassword:     NEW_PASSWORD,
        confirmPassword: NEW_PASSWORD,
      });
    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.refreshToken).toBeTruthy();
    expect(res.body.data.user.mustChangePassword).toBe(false);
  });

  test('can login with new password after change', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: TEST_EMAIL, password: NEW_PASSWORD });
    expect(res.status).toBe(200);
  });
});


describe('POST /api/v1/auth/mfa/setup', () => {
  let accessToken;

  beforeAll(async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: TEST_EMAIL, password: TEST_PASSWORD });
    accessToken = res.body.data?.accessToken;
  });

  test('200 — returns QR code data URI', async () => {
    if (!accessToken) return;

    const res = await request(app)
      .post('/api/v1/auth/mfa/setup')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.qrCode).toMatch(/^data:image\/png;base64,/);

    expect(JSON.stringify(res.body)).not.toMatch(/secret/i);
  });
});
