'use strict';

const { Router } = require('express');
const controller = require('./tenant.controller');
const { asyncHandler } = require('../../middleware/asyncHandler');
const validator   = require('./tenant.validator');
const { authenticate }    = require('../../middleware/authenticate');
const { ownerAndAbove }   = require('../../middleware/authorize');
const { requireTenantContext } = require('../../middleware/tenantContext');
const { validate } = require('../../middleware/validateRequest');

const router = Router();

router.get(
  '/me',
  authenticate,
  requireTenantContext,
  ownerAndAbove,
  asyncHandler(controller.getMe),
);

router.patch(
  '/me',
  authenticate,
  requireTenantContext,
  ownerAndAbove,
  validate({ body: validator.updateTenant }),
  asyncHandler(controller.updateMe),
);

module.exports = router;
