'use strict';

const { Router } = require('express');
const { asyncHandler } = require('../../middleware/asyncHandler');
const conversationService = require('../conversations/conversation.service');
const env = require('../../config/env');
const { safeCompare } = require('../../utils/crypto');
const logger = require('../../utils/logger');

const router = Router();

router.get('/', (req, res) => {
  const mode = String(req.query['hub.mode'] || '');
  const token = String(req.query['hub.verify_token'] || '');
  const challenge = req.query['hub.challenge'];
  const expected = env.whatsapp.verifyToken;
  if (mode === 'subscribe' && expected && safeCompare(token, expected)) {
    return res.status(200).send(String(challenge ?? ''));
  }
  logger.warn({ mode }, 'WhatsApp webhook verification rejected');
  return res.status(403).send('Forbidden');
});

router.post('/', asyncHandler(async (req, res) => {
  const result = await conversationService.ingestWhatsAppPayload(req.body, {
    signatureHeader: req.headers['x-hub-signature-256'],
    rawBody: req.rawBody,
  });
  if (!result.success && result.reason === 'SIGNATURE_INVALID') {
    return res.status(403).json({ ok: false });
  }
  return res.status(200).json({ ok: true });
}));

module.exports = router;
