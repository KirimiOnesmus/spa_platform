'use strict';

const {
  outcomeFromStatus,
  sanitizeQuery,
} = require('../../src/utils/apiClientRequestLog');

describe('api client request log helpers', () => {
  test('maps HTTP statuses to diagnostic outcomes', () => {
    expect(outcomeFromStatus(200)).toBe('success');
    expect(outcomeFromStatus(401)).toBe('auth_failed');
    expect(outcomeFromStatus(403)).toBe('forbidden');
    expect(outcomeFromStatus(404)).toBe('not_found');
    expect(outcomeFromStatus(422)).toBe('client_error');
    expect(outcomeFromStatus(500)).toBe('error');
  });

  test('strips secrets from query strings', () => {
    const encoded = sanitizeQuery({
      branchId: 'b1',
      token: 'should-not-appear',
      client_secret: 'hidden',
    });
    expect(encoded).toContain('branchId=b1');
    expect(encoded).not.toContain('should-not-appear');
    expect(encoded).not.toContain('hidden');
  });
});
