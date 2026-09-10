'use strict';

const request = require('supertest');
const { createApp } = require('../../src/app');
const db = require('../../src/config/database');
const { hashPassword } = require('../../src/utils/password');
const { generateId } = require('../../src/utils/crypto');
const { LIMITS } = require('../../src/config/constants');

let app;
const PASSWORD = 'AttTest@2026!';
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

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  app = createApp();
  await db.checkConnection();

  const hash = await hashPassword(PASSWORD);
  ids.tenantId = generateId();
  ids.branchId = generateId();
  ids.ownerId  = generateId();
  ids.staffId  = generateId();

  await db.query(
    `INSERT INTO tenants (tenant_id, name, slug, status)
     VALUES (?, 'Attendance Int Tenant', ?, 'active')`,
    [ids.tenantId, `att-int-${ids.tenantId.slice(0, 8)}`],
  );
  await db.query(
    `INSERT INTO branches (branch_id, tenant_id, name, timezone)
     VALUES (?, ?, 'Front Desk', 'Africa/Nairobi')`,
    [ids.branchId, ids.tenantId],
  );
  await db.query(
    `INSERT INTO users (user_id, tenant_id, role, name, email, password_hash, status)
     VALUES (?, ?, 'owner', 'Att Owner', ?, ?, 'active')`,
    [ids.ownerId, ids.tenantId, `owner-att-${ids.ownerId.slice(0, 8)}@test.internal`, hash],
  );
  await db.query(
    `INSERT INTO users (user_id, tenant_id, role, name, email, password_hash, status)
     VALUES (?, ?, 'staff', 'Att Staff', ?, ?, 'active')`,
    [ids.staffId, ids.tenantId, `staff-att-${ids.staffId.slice(0, 8)}@test.internal`, hash],
  );
  await db.query(
    `INSERT INTO user_branch_assignments (assignment_id, user_id, tenant_id, branch_id)
     VALUES (?, ?, ?, ?)`,
    [generateId(), ids.staffId, ids.tenantId, ids.branchId],
  );

  ids.ownerEmail = `owner-att-${ids.ownerId.slice(0, 8)}@test.internal`;
});

afterAll(async () => {
  await db.query('DELETE FROM staff_shifts WHERE tenant_id = ?', [ids.tenantId]);
  await db.query(
    `DELETE FROM qr_tokens WHERE tenant_id = ?`,
    [ids.tenantId],
  );
  await db.query('DELETE FROM staff_id_cards WHERE tenant_id = ?', [ids.tenantId]);
  await db.query('DELETE FROM attendance_devices WHERE tenant_id = ?', [ids.tenantId]);
  await db.query('DELETE FROM audit_logs WHERE tenant_id = ?', [ids.tenantId]);
  await db.query('DELETE FROM refresh_tokens WHERE user_id IN (?, ?)', [ids.ownerId, ids.staffId]);
  await db.query('DELETE FROM user_branch_assignments WHERE tenant_id = ?', [ids.tenantId]);
  await db.query('DELETE FROM users WHERE tenant_id = ?', [ids.tenantId]);
  await db.query('DELETE FROM branches WHERE tenant_id = ?', [ids.tenantId]);
  await db.query('DELETE FROM tenants WHERE tenant_id = ?', [ids.tenantId]);
  await db.closePool();
});

describe('staff ID + attendance flow', () => {
  let accessToken;
  let device;
  let issued;

  test('provision device → issue card → clock in → clock out → rotate QR', async () => {
    accessToken = await login(ids.ownerEmail);

    const provisioned = await request(app)
      .post('/api/v1/devices')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ branchId: ids.branchId, name: 'Front desk scanner' });

    expect(provisioned.status).toBe(201);
    expect(provisioned.body.data.deviceKey).toBeDefined();
    expect(provisioned.body.data.deviceSecret).toBeDefined();
    device = provisioned.body.data;

    const cardRes = await request(app)
      .post(`/api/v1/staff/${ids.staffId}/id-card/issue`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ branchId: ids.branchId });

    expect(cardRes.status).toBe(201);
    expect(cardRes.body.data.qrToken).toHaveLength(LIMITS.TOKEN_BYTES * 2);
    expect(cardRes.body.data.qrCode).toMatch(/^data:image\/png;base64,/);
    expect(cardRes.body.data.cardNumber).toHaveLength(LIMITS.ID_CARD_NUMBER_LENGTH);
    issued = cardRes.body.data;

    const clockIn = await request(app)
      .post('/api/v1/attendance/scan')
      .set(deviceHeaders(device))
      .send({ token: issued.qrToken });

    expect(clockIn.status).toBe(200);
    expect(clockIn.body.data.action).toBe('clock_in');
    expect(clockIn.body.data.shift.status).toBe('open');
    expect(clockIn.body.data.shift.user_id).toBe(ids.staffId);

    const upperCase = await request(app)
      .post('/api/v1/attendance/scan')
      .set(deviceHeaders(device))
      .send({ token: issued.qrToken.toUpperCase() });

    expect(upperCase.status).toBe(200);
    expect(upperCase.body.data.action).toBe('ignored');

    await db.query(
      `UPDATE staff_shifts SET clock_in_at = DATE_SUB(NOW(), INTERVAL ? SECOND)
        WHERE shift_id = ?`,
      [LIMITS.ATTENDANCE_SCAN_DEBOUNCE_SECONDS + 5, clockIn.body.data.shift.shift_id],
    );

    const clockOut = await request(app)
      .post('/api/v1/attendance/scan')
      .set(deviceHeaders(device))
      .send({ token: issued.qrToken });

    expect(clockOut.status).toBe(200);
    expect(clockOut.body.data.action).toBe('clock_out');
    expect(clockOut.body.data.shift.status).toBe('closed');
    expect(clockOut.body.data.shift.clock_out_at).toBeTruthy();

    const row = await db.queryOne(
      'SELECT * FROM staff_shifts WHERE shift_id = ?',
      [clockOut.body.data.shift.shift_id],
    );
    expect(row.status).toBe('closed');
    expect(row.card_id).toBe(issued.cardId);
    expect(row.clock_in_device_id).toBe(device.deviceId);
    expect(row.clock_out_device_id).toBe(device.deviceId);

    const rotated = await request(app)
      .post(`/api/v1/staff/${ids.staffId}/id-card/regenerate-qr`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({});

    expect(rotated.status).toBe(200);
    expect(rotated.body.data.qrToken).not.toBe(issued.qrToken);
    expect(rotated.body.data.version).toBe(2);

    const oldScan = await request(app)
      .post('/api/v1/attendance/scan')
      .set(deviceHeaders(device))
      .send({ token: issued.qrToken });

    expect(oldScan.status).toBe(403);
    expect(oldScan.body.error.message).toMatch(/scan rejected/i);

    const newScan = await request(app)
      .post('/api/v1/attendance/scan')
      .set(deviceHeaders(device))
      .send({ token: rotated.body.data.qrToken });

    expect(newScan.status).toBe(200);
    expect(newScan.body.data.action).toBe('clock_in');
  });
});
