'use strict';

jest.mock('../../src/config/database');
jest.mock('../../src/utils/dualWrite');
jest.mock('../../src/utils/password');
jest.mock('../../src/utils/crypto');

describe('tenant provisioning transaction', () => {
  let provisionTenant;
  let db;
  let enqueueWrite;
  let hashPassword;
  let encrypt;

  const baseBody = {
    tenant: {
      name: 'Rollback Beauty',
      slug: 'rollback-beauty',
      subscriptionPlan: 'starter',
      status: 'trial',
      defaultTimezone: 'Africa/Nairobi',
    },
    owner: {
      enabled: true,
      name: 'Owner',
      email: 'owner@example.com',
      phone: '0700000000',
      password: 'A-very-secure-password',
    },
    branch: {
      enabled: true,
      name: 'Main Branch',
      locationType: 'branch',
      timezone: 'Africa/Nairobi',
      minAdvanceNoticeHours: 2,
      maxAdvanceBookingDays: 90,
      cancellationWindowHours: 24,
    },
    paymentAccount: {
      enabled: true,
      provider: 'mpesa',
      accountName: 'Rollback Beauty Till',
      credentials: { consumerKey: 'secret' },
    },
  };

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();

    db = require('../../src/config/database');
    enqueueWrite = require('../../src/utils/dualWrite').enqueueWrite;
    hashPassword = require('../../src/utils/password').hashPassword;
    const crypto = require('../../src/utils/crypto');
    encrypt = crypto.encrypt;
    crypto.generateId.mockReturnValue('generated-id');
    hashPassword.mockResolvedValue('ARGON2_HASH');
    encrypt.mockReturnValue('ENCRYPTED_CREDENTIALS');
    db.withTransaction.mockImplementation(async (callback) => callback({ execute: jest.fn() }));
    provisionTenant = require('../../src/modules/platform/platform.provision.service').provisionTenant;
  });

  test('commits the complete package and queues mirror writes only after commit', async () => {
    const events = [];
    db.queryOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    db.query.mockResolvedValue([]);
    db.withTransaction.mockImplementation(async (callback) => {
      events.push('transaction-start');
      const result = await callback({ execute: jest.fn() });
      events.push('transaction-commit');
      return result;
    });

    const result = await provisionTenant(baseBody, 'system-admin-1');

    expect(result.success).toBe(true);
    expect(events).toEqual(['transaction-start', 'transaction-commit']);
    expect(db.query).toHaveBeenCalledTimes(4);
    expect(enqueueWrite).toHaveBeenCalledTimes(4);
    expect(enqueueWrite.mock.invocationCallOrder.every(
      (order) => order > db.withTransaction.mock.invocationCallOrder[0],
    )).toBe(true);
    expect(hashPassword).toHaveBeenCalledWith(baseBody.owner.password);
    expect(encrypt).toHaveBeenCalledWith(JSON.stringify(baseBody.paymentAccount.credentials));
  });

  test('rolls back when owner creation fails and creates no secondary-store writes', async () => {
    let rollbackObserved = false;
    db.queryOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);

    db.withTransaction.mockImplementation(async (callback) => {
      const conn = { execute: jest.fn() };
      try {
        await callback(conn);
      } catch (err) {
        rollbackObserved = true;
        throw err;
      }
    });

    db.query
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(Object.assign(new Error('owner insert failed'), { code: 'ER_DUP_ENTRY' }));

    const result = await provisionTenant(baseBody, 'system-admin-1');

    expect(rollbackObserved).toBe(true);
    expect(result).toEqual({ success: false, reason: 'DUPLICATE' });
    expect(enqueueWrite).not.toHaveBeenCalled();
  });

  test('rolls back when payment account creation fails after tenant, branch and owner inserts', async () => {
    let rollbackObserved = false;
    db.queryOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);

    db.withTransaction.mockImplementation(async (callback) => {
      const conn = { execute: jest.fn() };
      try {
        await callback(conn);
      } catch (err) {
        rollbackObserved = true;
        throw err;
      }
    });

    db.query
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error('payment configuration failed'));

    await expect(provisionTenant(baseBody, 'system-admin-1'))
      .rejects.toThrow('payment configuration failed');

    expect(rollbackObserved).toBe(true);
    expect(enqueueWrite).not.toHaveBeenCalled();
  });

  test('does not create anything when tenant slug already exists', async () => {
    db.queryOne.mockResolvedValueOnce({ tenant_id: 'existing-tenant' });

    const result = await provisionTenant(baseBody, 'system-admin-1');

    expect(result).toEqual({ success: false, reason: 'SLUG_TAKEN' });
    expect(db.query).not.toHaveBeenCalled();
    expect(enqueueWrite).not.toHaveBeenCalled();
  });

  test('does not create anything when owner email already exists', async () => {
    db.queryOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ user_id: 'existing-user' });

    const result = await provisionTenant(baseBody, 'system-admin-1');

    expect(result).toEqual({ success: false, reason: 'EMAIL_TAKEN' });
    expect(db.query).not.toHaveBeenCalled();
    expect(enqueueWrite).not.toHaveBeenCalled();
  });
});
