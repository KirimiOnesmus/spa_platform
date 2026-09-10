'use strict';

const request = require('supertest');
const { createApp } = require('../../src/app');
const db = require('../../src/config/database');
const { hashPassword } = require('../../src/utils/password');
const { generateId, generateToken } = require('../../src/utils/crypto');
const { LIMITS, AUDIT_ACTION } = require('../../src/config/constants');

let app;
const PASSWORD = 'AttSec@2026!';
const ids = {};

async function login(email) {
  const res = await request(app)
    .post('/api/v1/auth/login')
    .send({ email, password: PASSWORD });
  expect(res.status).toBe(200);
  return res.body.data.accessToken;
}

function deviceHeaders(device) {
  return {
    'X-Device-Key':    device.deviceKey,
    'X-Device-Secret': device.deviceSecret,
  };
}

async function waitForAudit(action, tenantId) {
  for (let attempt = 0; attempt < 15; attempt += 1) {
    const row = await db.queryOne(
      `SELECT * FROM audit_logs
        WHERE action = ? AND tenant_id = ?
        ORDER BY created_at DESC LIMIT 1`,
      [action, tenantId],
    );
    if (row) return row;
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  return null;
}

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  app = createApp();
  await db.checkConnection();

  const hash = await hashPassword(PASSWORD);
  ids.tenantId  = generateId();
  ids.branchA   = generateId();
  ids.branchB   = generateId();
  ids.ownerId   = generateId();
  ids.managerA  = generateId();
  ids.staffA    = generateId();
  ids.staffB    = generateId();

  await db.query(
    `INSERT INTO tenants (tenant_id, name, slug, status) VALUES (?, 'Att Sec Tenant', ?, 'active')`,
    [ids.tenantId, `att-sec-${ids.tenantId.slice(0, 8)}`],
  );
  await db.query(
    `INSERT INTO branches (branch_id, tenant_id, name, timezone) VALUES (?, ?, 'Branch A', 'Africa/Nairobi')`,
    [ids.branchA, ids.tenantId],
  );
  await db.query(
    `INSERT INTO branches (branch_id, tenant_id, name, timezone) VALUES (?, ?, 'Branch B', 'Africa/Nairobi')`,
    [ids.branchB, ids.tenantId],
  );

  ids.ownerEmail   = `owner-attsec-${ids.ownerId.slice(0, 8)}@test.internal`;
  ids.managerEmail = `mgr-attsec-${ids.managerA.slice(0, 8)}@test.internal`;

  await db.query(
    `INSERT INTO users (user_id, tenant_id, role, name, email, password_hash, status)
     VALUES (?, ?, 'owner', 'Sec Owner', ?, ?, 'active')`,
    [ids.ownerId, ids.tenantId, ids.ownerEmail, hash],
  );
  await db.query(
    `INSERT INTO users (user_id, tenant_id, role, name, email, password_hash, status)
     VALUES (?, ?, 'manager', 'Manager A', ?, ?, 'active')`,
    [ids.managerA, ids.tenantId, ids.managerEmail, hash],
  );
  await db.query(
    `INSERT INTO users (user_id, tenant_id, role, name, email, password_hash, status)
     VALUES (?, ?, 'staff', 'Staff A', ?, ?, 'active')`,
    [ids.staffA, ids.tenantId, `staff-a-attsec-${ids.staffA.slice(0, 8)}@test.internal`, hash],
  );
  await db.query(
    `INSERT INTO users (user_id, tenant_id, role, name, email, password_hash, status)
     VALUES (?, ?, 'staff', 'Staff B', ?, ?, 'active')`,
    [ids.staffB, ids.tenantId, `staff-b-attsec-${ids.staffB.slice(0, 8)}@test.internal`, hash],
  );

  await db.query(
    `INSERT INTO user_branch_assignments (assignment_id, user_id, tenant_id, branch_id) VALUES (?, ?, ?, ?)`,
    [generateId(), ids.managerA, ids.tenantId, ids.branchA],
  );
  await db.query(
    `INSERT INTO user_branch_assignments (assignment_id, user_id, tenant_id, branch_id) VALUES (?, ?, ?, ?)`,
    [generateId(), ids.staffA, ids.tenantId, ids.branchA],
  );
  await db.query(
    `INSERT INTO user_branch_assignments (assignment_id, user_id, tenant_id, branch_id) VALUES (?, ?, ?, ?)`,
    [generateId(), ids.staffB, ids.tenantId, ids.branchB],
  );
});

afterAll(async () => {
  await db.query('DELETE FROM staff_shifts WHERE tenant_id = ?', [ids.tenantId]);
  await db.query('DELETE FROM qr_tokens WHERE tenant_id = ?', [ids.tenantId]);
  await db.query('DELETE FROM staff_id_cards WHERE tenant_id = ?', [ids.tenantId]);
  await db.query('DELETE FROM attendance_devices WHERE tenant_id = ?', [ids.tenantId]);
  await db.query('DELETE FROM audit_logs WHERE tenant_id = ?', [ids.tenantId]);
  await db.query('DELETE FROM refresh_tokens WHERE tenant_id = ? OR user_id IN (?, ?, ?, ?)', [
    ids.tenantId, ids.ownerId, ids.managerA, ids.staffA, ids.staffB,
  ]);
  await db.query('DELETE FROM user_branch_assignments WHERE tenant_id = ?', [ids.tenantId]);
  await db.query('DELETE FROM users WHERE tenant_id = ?', [ids.tenantId]);
  await db.query('DELETE FROM branches WHERE tenant_id = ?', [ids.tenantId]);
  await db.query('DELETE FROM tenants WHERE tenant_id = ?', [ids.tenantId]);
  await db.closePool();
});

describe('attendance security', () => {
  let ownerToken;
  let managerToken;
  let deviceA;
  let deviceB;
  let cardA;
  let cardB;

  beforeAll(async () => {
    ownerToken   = await login(ids.ownerEmail);
    managerToken = await login(ids.managerEmail);

    const a = await request(app)
      .post('/api/v1/devices')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ branchId: ids.branchA, name: 'Scanner A' });
    const b = await request(app)
      .post('/api/v1/devices')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ branchId: ids.branchB, name: 'Scanner B' });
    expect(a.status).toBe(201);
    expect(b.status).toBe(201);
    deviceA = a.body.data;
    deviceB = b.body.data;

    const issuedA = await request(app)
      .post(`/api/v1/staff/${ids.staffA}/id-card/issue`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ branchId: ids.branchA });
    const issuedB = await request(app)
      .post(`/api/v1/staff/${ids.staffB}/id-card/issue`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ branchId: ids.branchB });
    expect(issuedA.status).toBe(201);
    expect(issuedB.status).toBe(201);
    cardA = issuedA.body.data;
    cardB = issuedB.body.data;
  });

  test('provision returns pairing payload and QR once', () => {
    expect(deviceA.deviceKey).toMatch(/^dev_/);
    expect(deviceA.deviceSecret).toMatch(/^dsk_/);
    expect(deviceA.pairing.k).toBe(deviceA.deviceKey);
    expect(deviceA.pairing.s).toBe(deviceA.deviceSecret);
    expect(deviceA.pairingQr).toMatch(/^data:image\/png;base64,/);
    expect(deviceA.kioskPath).toBe('/device');
  });

  test('manager cannot provision a scanner', async () => {
    const res = await request(app)
      .post('/api/v1/devices')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ branchId: ids.branchA, name: 'Manager scanner' });
    expect(res.status).toBe(403);
  });

  test('device heartbeat records last_seen_at', async () => {
    const res = await request(app)
      .post('/api/v1/attendance/device/heartbeat')
      .set(deviceHeaders(deviceA))
      .send({});
    expect(res.status).toBe(200);
    expect(res.body.data.paired).toBe(true);
    expect(res.body.data.branchName).toBe('Branch A');

    const row = await db.queryOne(
      'SELECT last_seen_at FROM attendance_devices WHERE device_id = ?',
      [deviceA.deviceId],
    );
    expect(row.last_seen_at).toBeTruthy();
  });

  test('cross-branch scan is 403 and writes ATTENDANCE_SCAN_REJECTED', async () => {
    const res = await request(app)
      .post('/api/v1/attendance/scan')
      .set(deviceHeaders(deviceB))
      .send({ token: cardA.qrToken });

    expect(res.status).toBe(403);
    expect(res.body.error.message).toMatch(/scan rejected/i);

    const audit = await waitForAudit(AUDIT_ACTION.ATTENDANCE_SCAN_REJECTED, ids.tenantId);
    expect(audit).toBeTruthy();
    expect(audit.failure_reason).toBe('cross_branch');
    expect(audit.branch_id).toBe(ids.branchB);
  });

  test('staff assigned to both branches can scan at the other branch scanner', async () => {
    const staffC = generateId();
    await db.query(
      `INSERT INTO users (user_id, tenant_id, role, name, email, password_hash, status)
       VALUES (?, ?, 'staff', 'Staff C', ?, ?, 'active')`,
      [staffC, ids.tenantId, `staff-c-attsec-${staffC.slice(0, 8)}@test.internal`, await hashPassword(PASSWORD)],
    );
    await db.query(
      `INSERT INTO user_branch_assignments (assignment_id, user_id, tenant_id, branch_id) VALUES (?, ?, ?, ?)`,
      [generateId(), staffC, ids.tenantId, ids.branchA],
    );
    await db.query(
      `INSERT INTO user_branch_assignments (assignment_id, user_id, tenant_id, branch_id) VALUES (?, ?, ?, ?)`,
      [generateId(), staffC, ids.tenantId, ids.branchB],
    );

    const issued = await request(app)
      .post(`/api/v1/staff/${staffC}/id-card/issue`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ branchId: ids.branchA });
    expect(issued.status).toBe(201);

    const res = await request(app)
      .post('/api/v1/attendance/scan')
      .set(deviceHeaders(deviceB))
      .send({ token: issued.body.data.qrToken });

    expect(res.status).toBe(200);
    expect(res.body.data.action).toBe('clock_in');
  });

  test('owner badge with no home branch clocks in at a branch scanner', async () => {
    const issued = await request(app)
      .post(`/api/v1/staff/${ids.ownerId}/id-card/issue`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({});
    expect(issued.status).toBe(201);
    expect(issued.body.data.branchId == null).toBe(true);

    const res = await request(app)
      .post('/api/v1/attendance/scan')
      .set(deviceHeaders(deviceA))
      .send({ token: issued.body.data.qrToken });

    expect(res.status).toBe(200);
    expect(res.body.data.action).toBe('clock_in');
  });

  test('dispatch officer badge clocks in at a branch they are not assigned to', async () => {
    const dispatchId = generateId();
    await db.query(
      `INSERT INTO users (user_id, tenant_id, role, name, email, password_hash, status)
       VALUES (?, ?, 'dispatch_officer', 'Dispatch Roamer', ?, ?, 'active')`,
      [dispatchId, ids.tenantId, `dispatch-attsec-${dispatchId.slice(0, 8)}@test.internal`, await hashPassword(PASSWORD)],
    );
    await db.query(
      `INSERT INTO user_branch_assignments (assignment_id, user_id, tenant_id, branch_id) VALUES (?, ?, ?, ?)`,
      [generateId(), dispatchId, ids.tenantId, ids.branchA],
    );

    const issued = await request(app)
      .post(`/api/v1/staff/${dispatchId}/id-card/issue`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ branchId: ids.branchA });
    expect(issued.status).toBe(201);

    const res = await request(app)
      .post('/api/v1/attendance/scan')
      .set(deviceHeaders(deviceB))
      .send({ token: issued.body.data.qrToken });

    expect(res.status).toBe(200);
    expect(res.body.data.action).toBe('clock_in');
  });

  test('scan flood beyond ATTENDANCE_SCAN_PER_MINUTE is 429', async () => {
    const responses = [];
    for (let i = 0; i < LIMITS.ATTENDANCE_SCAN_PER_MINUTE + 1; i += 1) {
      const res = await request(app)
        .post('/api/v1/attendance/scan')
        .set(deviceHeaders(deviceA))
        .send({ token: cardA.qrToken });
      responses.push(res.status);
    }
    expect(responses).toContain(429);
    expect(responses[responses.length - 1]).toBe(429);
  });

  test('manager at branch A cannot issue a card for branch B staff', async () => {
    const res = await request(app)
      .post(`/api/v1/staff/${ids.staffB}/id-card/issue`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ branchId: ids.branchB });

    expect([403, 404]).toContain(res.status);
  });

  test('deactivated card token is rejected with the same message as an unknown token', async () => {
    const deactivated = await request(app)
      .post(`/api/v1/staff/${ids.staffB}/id-card/deactivate`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'inactive' });
    expect(deactivated.status).toBe(200);

    const dead = await request(app)
      .post('/api/v1/attendance/scan')
      .set(deviceHeaders(deviceB))
      .send({ token: cardB.qrToken });

    const unknown = await request(app)
      .post('/api/v1/attendance/scan')
      .set(deviceHeaders(deviceB))
      .send({ token: generateToken(32) });

    expect(dead.status).toBe(403);
    expect(unknown.status).toBe(403);
    expect(dead.body.error.message).toBe(unknown.body.error.message);
  });

  test('revoked device credentials are rejected on the next scan', async () => {
    const revoked = await request(app)
      .post(`/api/v1/devices/${deviceB.deviceId}/revoke`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({});
    expect(revoked.status).toBe(200);

    const res = await request(app)
      .post('/api/v1/attendance/scan')
      .set(deviceHeaders(deviceB))
      .send({ token: generateToken(32) });

    expect(res.status).toBe(401);
  });

  test('PATCH /attendance/shifts/:id without editReason is 422', async () => {
    const open = await db.queryOne(
      `SELECT shift_id FROM staff_shifts WHERE tenant_id = ? LIMIT 1`,
      [ids.tenantId],
    );
    expect(open).toBeTruthy();

    const res = await request(app)
      .patch(`/api/v1/attendance/shifts/${open.shift_id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ clockOutAt: new Date().toISOString() });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
