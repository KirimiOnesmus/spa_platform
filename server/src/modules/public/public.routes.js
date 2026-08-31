'use strict';

const { Router } = require('express');
const controller = require('./public.controller');
const { asyncHandler } = require('../../middleware/asyncHandler');
const validator = require('./public.validator');
const { generalLimiter } = require('../../middleware/rateLimiter');
const { validate } = require('../../middleware/validateRequest');

const router = Router();
router.use(generalLimiter);

router.get('/catalogue/:slug', validate({ params: validator.getCatalogueParams }), asyncHandler(controller.getCatalogueBySlug));

router.get('/booking/:token', validate({ params: validator.getBookingByTokenParams }), asyncHandler(controller.getBookingByToken));

router.get('/order/:token', validate({ params: validator.getOrderByTokenParams }), asyncHandler(controller.getOrderByToken));

router.get('/rating/:token', validate({ params: validator.submitRatingParams }), asyncHandler(controller.getRatingByToken));

router.post('/rating/:token', validate({ params: validator.submitRatingParams, body: validator.submitRatingBody }), asyncHandler(controller.submitRating));

router.post('/rating/:token/confirm', validate({ params: validator.submitRatingParams, body: validator.confirmReceiptBody }), asyncHandler(controller.confirmOrderReceipt));

module.exports = router;
