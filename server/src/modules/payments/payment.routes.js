'use strict';

const { Router } = require('express');
const controller = require('./payment.controller');
const { asyncHandler } = require('../../middleware/asyncHandler');
const validator = require('./payment.validator');
const { authenticate }    = require('../../middleware/authenticate');
const { managerAndAbove, ownerAndAbove } = require('../../middleware/authorize');
const { requireTenantContext }  = require('../../middleware/tenantContext');
const { resolveBranchScope }    = require('../../middleware/branchScope');
const { validate } = require('../../middleware/validateRequest');

const router = Router();
const common = [authenticate, requireTenantContext, resolveBranchScope];

router.get('/accounts', ...common, managerAndAbove, asyncHandler(controller.listAccounts));

router.post('/accounts', ...common, ownerAndAbove, validate({ body: validator.createAccountBody }), asyncHandler(controller.createAccount));

router.get('/', ...common, managerAndAbove, validate({ query: validator.listPaymentsQuery }), asyncHandler(controller.listPayments));

router.post('/', ...common, managerAndAbove, validate({ body: validator.createPaymentBody }), asyncHandler(controller.createPayment));

router.get('/exceptions', ...common, managerAndAbove, validate({ query: validator.listExceptionsQuery }), asyncHandler(controller.listExceptions));

router.post('/exceptions/:exceptionId/resolve', ...common, managerAndAbove, validate({ params: validator.resolveExceptionParams, body: validator.resolveExceptionBody }), asyncHandler(controller.resolveException));

router.post('/:paymentId/confirm', ...common, managerAndAbove, validate({ params: validator.confirmPaymentParams, body: validator.confirmPaymentBody }), asyncHandler(controller.confirmPayment));

router.get('/:paymentId/receipt', ...common, managerAndAbove, validate({ params: validator.paymentIdParams }), asyncHandler(controller.getReceipt));

router.get('/:paymentId', ...common, managerAndAbove, validate({ params: validator.paymentIdParams }), asyncHandler(controller.getPayment));

router.get('/reference/:referenceType/:referenceId', ...common, managerAndAbove, validate({ params: validator.getPaymentsByReferenceParams }), asyncHandler(controller.getPaymentsByReference));

module.exports = router;
