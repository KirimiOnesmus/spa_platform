'use strict';

jest.mock('../../src/config/database', () => ({
  query: jest.fn(),
  queryOne: jest.fn(),
}));
jest.mock('../../src/utils/dualWrite', () => ({ enqueueWrite: jest.fn() }));

const db = require('../../src/config/database');
const { enqueueWrite } = require('../../src/utils/dualWrite');
const paymentRepository = require('../../src/repositories/payment.repository');

describe('payment receipts', () => {
  beforeEach(() => jest.clearAllMocks());

  test('issues a stable receipt number and timestamp when payment is confirmed', async () => {
    db.query.mockResolvedValue({ affectedRows: 1 });
    db.queryOne.mockResolvedValue({
      payment_id: 'payment-a',
      tenant_id: 'tenant-a',
      status: 'confirmed',
      receipt_number: 'RCPT-20261201-PAYMENTA',
      receipt_issued_at: '2026-12-01T07:00:00.000Z',
    });

    const payment = await paymentRepository.confirmPayment('payment-a', 'tenant-a', { gatewayRef: 'cash', confirmedBy: 'user-a' });

    expect(payment.receipt_number).toBe('RCPT-20261201-PAYMENTA');
    expect(payment.receipt_issued_at).toBeTruthy();
    expect(db.query).toHaveBeenCalledWith(expect.stringContaining('receipt_number = COALESCE(receipt_number'), expect.any(Array));
    expect(db.query).toHaveBeenCalledWith(expect.stringContaining("status IN ('pending', 'confirmed')"), expect.any(Array));
    expect(enqueueWrite).toHaveBeenCalledWith(expect.objectContaining({ payload: expect.objectContaining({ receipt_number: payment.receipt_number }) }));
  });

  test('does not create a receipt for a payment that cannot be confirmed', async () => {
    db.query.mockResolvedValue({ affectedRows: 0 });

    const payment = await paymentRepository.confirmPayment('payment-a', 'tenant-a', { gatewayRef: 'cash' });

    expect(payment).toBeNull();
    expect(db.queryOne).not.toHaveBeenCalled();
    expect(enqueueWrite).not.toHaveBeenCalled();
  });
});
