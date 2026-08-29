'use strict';

const { Router } = require('express');
const controller = require('./public.controller');
const { asyncHandler } = require('../../middleware/asyncHandler');
const validator = require('./public.validator');
const { generalLimiter } = require('../../middleware/rateLimiter');
const { validate } = require('../../middleware/validateRequest');

const router = Router();
router.use(generalLimiter);

router.get('/booking/:token', validate({ params: validator.getBookingByTokenParams }), asyncHandler(controller.getBookingByToken));

router.get('/order/:token', validate({ params: validator.getOrderByTokenParams }), asyncHandler(controller.getOrderByToken));

router.post('/rating/:token', validate({ params: validator.submitRatingParams, body: validator.submitRatingBody }), asyncHandler(controller.submitRating));

module.exports = router;
