'use strict';

jest.mock('../../src/config/database', () => ({
  query: jest.fn(),
  queryOne: jest.fn(),
}));

const db = require('../../src/config/database');
const notificationService = require('../../src/modules/notifications/notification.service');
const { ROLES } = require('../../src/config/constants');

describe('notification tenant isolation', () => {
  beforeEach(() => jest.clearAllMocks());

  test('does not compose a direct message for a user outside the active tenant', async () => {
    db.queryOne.mockResolvedValue(null);

    const result = await notificationService.composeInbox({
      ctxTenantId: 'tenant-a',
      ctxUserId: 'manager-a',
      ctxRole: ROLES.MANAGER,
      ctxBody: {
        audience: 'user',
        recipientUserId: 'user-from-tenant-b',
        title: 'Private notice',
        body: 'Tenant scoped content',
      },
    });

    expect(result).toEqual({ success: false, reason: 'INBOX_BAD_RECIPIENT' });
    expect(db.queryOne).toHaveBeenCalledWith(
      expect.stringContaining('user_id = ? AND tenant_id = ?'),
      ['user-from-tenant-b', 'tenant-a'],
    );
    expect(db.query).not.toHaveBeenCalled();
  });

  test('marks read only when the message is visible to this tenant and user', async () => {
    db.query.mockResolvedValue({ affectedRows: 0 });

    const result = await notificationService.markInboxRead({
      ctxTenantId: 'tenant-a',
      ctxUserId: 'user-a',
      ctxParams: { messageId: 'message-b' },
    });

    expect(result).toEqual({ success: false, reason: 'NOTIFICATIONS_INBOX_NOTFOUND' });
    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining("m.audience = 'user' AND m.recipient_user_id = ? AND m.tenant_id = ?"),
      ['user-a', 'message-b', 'user-a', 'tenant-a', 'tenant-a', 'tenant-a'],
    );
  });
});
