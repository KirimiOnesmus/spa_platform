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

router.get(
  '/availability/:slug',
  validate({ params: validator.getCatalogueParams, query: validator.publicAvailabilityQuery }),
  asyncHandler(controller.listPublicAvailability),
);
router.post(
  '/bookings/:slug',
  validate({ params: validator.getCatalogueParams, body: validator.publicCreateBookingBody }),
  asyncHandler(controller.createPublicBooking),
);
router.post(
  '/bookings/:slug/lookup',
  validate({ params: validator.getCatalogueParams, body: validator.publicLookupBookingBody }),
  asyncHandler(controller.lookupPublicBooking),
);

router.get('/chat/:slug', validate({ params: validator.publicChatParams }), asyncHandler(controller.getPublicChat));
router.post('/chat/:slug/session', validate({ params: validator.publicChatParams, body: validator.publicChatStartBody }), asyncHandler(controller.startPublicChat));
router.get('/chat/:slug/messages', validate({ params: validator.publicChatParams, query: validator.publicChatMessagesQuery }), asyncHandler(controller.listPublicChatMessages));
router.post('/chat/:slug/messages', validate({ params: validator.publicChatParams, body: validator.publicChatMessageBody }), asyncHandler(controller.postPublicChatMessage));

router.get('/checkout/:token', validate({ params: validator.checkoutTokenParams }), asyncHandler(controller.getCheckoutByToken));
router.post('/checkout/:token/pay', validate({ params: validator.checkoutTokenParams, body: validator.checkoutPayBody }), asyncHandler(controller.startCheckoutPayment));
router.get('/checkout/:token/status', validate({ params: validator.checkoutTokenParams }), asyncHandler(controller.getCheckoutStatus));

router.get('/booking/:token', validate({ params: validator.getBookingByTokenParams }), asyncHandler(controller.getBookingByToken));

router.get('/order/:token', validate({ params: validator.getOrderByTokenParams }), asyncHandler(controller.getOrderByToken));

router.get('/rating/:token', validate({ params: validator.submitRatingParams }), asyncHandler(controller.getRatingByToken));

router.post('/rating/:token', validate({ params: validator.submitRatingParams, body: validator.submitRatingBody }), asyncHandler(controller.submitRating));

router.post('/rating/:token/confirm', validate({ params: validator.submitRatingParams, body: validator.confirmReceiptBody }), asyncHandler(controller.confirmOrderReceipt));

module.exports = router;
