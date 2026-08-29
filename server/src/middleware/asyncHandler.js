'use strict';

/**
 * Wrap an async Express handler so rejected promises are forwarded to the
 * application's error middleware. Express 4 does not do this automatically.
 */
function asyncHandler(handler) {
  return function wrappedAsyncHandler(req, res, next) {
    return Promise.resolve(handler(req, res, next)).catch(next);
  };
}

module.exports = { asyncHandler };
