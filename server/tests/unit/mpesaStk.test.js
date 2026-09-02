'use strict';

const {
  toMsisdn,
  isSandboxTestMsisdn,
  darajaTimestamp,
  isPublicHttpsCallback,
} = require('../../src/utils/mpesaStk');

describe('M-Pesa STK helpers', () => {
  test('normalises Kenyan mobiles to a Daraja MSISDN', () => {
    expect(toMsisdn('0796161027')).toBe('254796161027');
    expect(toMsisdn('+254796161027')).toBe('254796161027');
    expect(toMsisdn('254796161027')).toBe('254796161027');
  });

  test('builds the Daraja timestamp in Africa/Nairobi, not UTC', () => {
    const utc = new Date('2026-09-02T13:15:04Z');
    expect(darajaTimestamp(utc)).toBe('20260902161504');
  });

  test('only treats the Safaricom sandbox number as a test MSISDN', () => {
    expect(isSandboxTestMsisdn('254708374149')).toBe(true);
    expect(isSandboxTestMsisdn('254796161027')).toBe(false);
  });

  test('requires a public https callback URL', () => {
    expect(isPublicHttpsCallback('/api/v1/webhooks/payments/mpesa')).toBe(false);
    expect(isPublicHttpsCallback('http://example.com/api/v1/webhooks/payments/mpesa')).toBe(false);
    expect(isPublicHttpsCallback('https://localhost/api/v1/webhooks/payments/mpesa')).toBe(false);
    expect(isPublicHttpsCallback('https://pay.example.com/api/v1/webhooks/payments/mpesa')).toBe(true);
  });
});
