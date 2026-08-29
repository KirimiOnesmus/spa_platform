'use strict';

const { asyncHandler } = require('../../src/middleware/asyncHandler');

describe('asyncHandler', () => {
  test('forwards rejected promises to next', async () => {
    const error = new Error('boom');
    const next = jest.fn();
    const handler = asyncHandler(async () => {
      throw error;
    });

    handler({}, {}, next);
    await new Promise((resolve) => setImmediate(resolve));

    expect(next).toHaveBeenCalledWith(error);
  });

  test('returns the wrapped handler promise', async () => {
    const next = jest.fn();
    const handler = asyncHandler(async () => 'ok');

    await expect(handler({}, {}, next)).resolves.toBe('ok');
    expect(next).not.toHaveBeenCalled();
  });
});
