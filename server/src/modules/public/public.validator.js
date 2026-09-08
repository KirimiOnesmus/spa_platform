'use strict';

const Joi = require('joi');
const { phoneSchema } = require('../../utils/phone');
const { sanitizeActionToken } = require('../../utils/actionTokenFormat');

const actionTokenSchema = Joi.string().trim().required().custom((value, helpers) => {
  const cleaned = sanitizeActionToken(value);
  if (!/^[a-f0-9]{64}$/.test(cleaned)) {
    return helpers.error('any.custom');
  }
  return cleaned;
}).messages({
  'any.custom': 'This payment link is invalid or has expired',
  'string.empty': 'This payment link is invalid or has expired',
  'any.required': 'This payment link is invalid or has expired',
});

const getBookingByTokenParams = Joi.object({ token: actionTokenSchema });

const checkoutTokenParams = Joi.object({ token: actionTokenSchema });

const checkoutPayBody = Joi.object({
  phone: phoneSchema(Joi).required(),
  customerName: Joi.string().trim().max(150).allow('', null).optional(),
});

const getOrderByTokenParams = Joi.object({ token: actionTokenSchema });

const submitRatingParams = Joi.object({ token: actionTokenSchema });

const submitRatingBody = Joi.object({
    score:   Joi.number().integer().min(1).max(5).required(),
    comment: Joi.string().trim().max(1000).optional(),
  });

const getCatalogueParams = Joi.object({ slug: Joi.string().trim().min(2).max(80).required() });

const publicChatParams = Joi.object({ slug: Joi.string().trim().min(2).max(80).required() });

const publicChatStartBody = Joi.object({
  name: Joi.string().trim().max(120).allow('', null).optional(),
  phone: Joi.string().trim().max(20).allow('', null).optional(),
  email: Joi.string().email().lowercase().trim().allow('', null).optional(),
});

const publicChatMessageBody = Joi.object({
  body: Joi.string().trim().min(1).max(4000).required(),
});

const publicChatMessagesQuery = Joi.object({
  afterId: Joi.string().uuid({ version: 'uuidv4' }).optional(),
  limit: Joi.number().integer().min(1).max(200).default(100),
});

const publicAvailabilityQuery = Joi.object({
  branchId: Joi.string().uuid({ version: 'uuidv4' }).required(),
  serviceId: Joi.string().uuid({ version: 'uuidv4' }).required(),
  date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required(),
  days: Joi.number().integer().min(1).max(7).optional(),
});

const publicCreateBookingBody = Joi.object({
  branchId: Joi.string().uuid({ version: 'uuidv4' }).required(),
  serviceId: Joi.string().uuid({ version: 'uuidv4' }).required(),
  staffId: Joi.string().uuid({ version: 'uuidv4' }).optional(),
  scheduledDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required(),
  scheduledTime: Joi.string().pattern(/^\d{2}:\d{2}(:\d{2})?$/).required(),
  customerName: Joi.string().trim().min(2).max(150).required(),
  customerPhone: phoneSchema(Joi).required(),
  customerEmail: Joi.string().email().lowercase().trim().max(150).optional(),
  notes: Joi.string().trim().max(2000).allow('', null).optional(),
});

const publicLookupBookingBody = Joi.object({
  phone: Joi.string().trim().max(80).allow('', null).optional(),
  email: Joi.string().trim().max(150).allow('', null).optional(),
  reference: Joi.string().trim().max(80).allow('', null).optional(),
  contact: Joi.string().trim().max(150).allow('', null).optional(),
}).custom((value, helpers) => {
  const phone = String(value.phone || '').trim();
  const email = String(value.email || '').trim();
  const reference = String(value.reference || '').trim();
  const contact = String(value.contact || '').trim();
  if (!phone && !email && !reference && !contact) {
    return helpers.error('any.custom');
  }
  return {
    phone: phone || null,
    email: email || null,
    reference: reference || null,
    contact: contact || null,
  };
}).messages({ 'any.custom': 'Enter a phone, email, or booking reference' });

const confirmReceiptBody = Joi.object({
  code: Joi.string().trim().min(1).max(80).required(),
  action: Joi.string().valid('complete', 'return').default('complete'),
  score: Joi.number().integer().min(1).max(5).optional(),
  comment: Joi.string().trim().max(1000).optional(),
});

module.exports = {
  checkoutTokenParams,
  checkoutPayBody,
  getBookingByTokenParams,
  getOrderByTokenParams,
  submitRatingParams,
  submitRatingBody,
  confirmReceiptBody,
  getCatalogueParams,
  publicChatParams,
  publicChatStartBody,
  publicChatMessageBody,
  publicChatMessagesQuery,
  publicAvailabilityQuery,
  publicCreateBookingBody,
  publicLookupBookingBody,
};
