'use strict';

const { Router } = require('express');
const controller = require('./auth.controller');
const { asyncHandler } = require('../../middleware/asyncHandler');
const validator  = require('./auth.validator');
const { validate }        = require('../../middleware/validateRequest');
const { authenticate }    = require('../../middleware/authenticate');
const { resolveBranchScope } = require('../../middleware/branchScope');
const { authLimiter, passwordResetLimiter } = require('../../middleware/rateLimiter');

const router = Router();


router.post(
  '/login',
  authLimiter,
  validate({ body: validator.login }),
  asyncHandler(controller.login),
);

router.post(
  '/mfa/verify',
  authLimiter,
  validate({ body: validator.verifyMfa }),
  asyncHandler(controller.verifyMfa),
);

router.post(
  '/token/refresh',
  authLimiter,
  validate({ body: validator.refreshToken }),
  asyncHandler(controller.refreshToken),
);

router.post(
  '/password/reset-request',
  passwordResetLimiter,
  validate({ body: validator.requestPasswordReset }),
  asyncHandler(controller.requestPasswordReset),
);

router.post(
  '/password/reset',
  passwordResetLimiter,
  validate({ body: validator.resetPassword }),
  asyncHandler(controller.resetPassword),
);


router.get(
  '/me',
  authenticate,
  resolveBranchScope,
  asyncHandler(controller.getMe),
);

router.post(
  '/logout',
  validate({ body: validator.refreshToken }),
  asyncHandler(controller.logout),
);

router.post(
  '/logout/all',
  authenticate,
  asyncHandler(controller.logoutAll),
);

router.post(
  '/mfa/setup',
  authenticate,
  asyncHandler(controller.setupTotp),
);

router.post(
  '/mfa/confirm',
  authenticate,
  validate({ body: validator.verifyTotp }),
  asyncHandler(controller.confirmTotp),
);

router.post(
  '/password/change',
  authenticate,
  validate({ body: validator.changePassword }),
  asyncHandler(controller.changePassword),
);

module.exports = router;
