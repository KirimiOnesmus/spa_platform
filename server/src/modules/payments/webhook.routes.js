'use strict';

const { Router } = require('express');
const { asyncHandler } = require('../../middleware/asyncHandler');
const { handleMpesaCallback } = require('./payment-provider.service');

const router = Router();

// Public provider callback. Do not place JWT authentication on this route.
// The handler resolves the payment attempt by the provider's checkout request ID
// and only updates the tenant/payment linked to that durable attempt record.
router.post('/mpesa', asyncHandler(async (req, res) => {
  const result = await handleMpesaCallback(req.body);
  // Daraja expects an acknowledgement even when the callback is not actionable.
  return res.status(200).json({ ResultCode: 0, ResultDesc: result.ok ? 'Accepted' : 'Accepted' });
}));

module.exports = router;
