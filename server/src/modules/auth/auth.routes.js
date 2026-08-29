'use strict';

const { Router } = require('express');
const controller = require('./auth.controller');
const { asyncHandler } = require('../../middleware/asyncHandler');
const validator  = require('./auth.validator');
const { validate }        = require('../../middleware/validateRequest');
const { authenticate }    = require('../../middleware/authenticate');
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
  
  (req, res) => res.status(202).json({ ok: true, message: 'If that email exists, a reset link has been sent' }),
);

router.post(
  '/password/reset',
  passwordResetLimiter,
  validate({ body: validator.resetPassword }),
 
  (req, res) => res.status(501).json({ ok: false, error: { code: 'NOT_IMPLEMENTED', message: 'Available in Phase 2' } }),
);


router.get(
  '/me',
  authenticate,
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
