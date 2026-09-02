'use strict';

const Joi = require('joi');
const { schemas } = require('../../middleware/validateRequest');
const { CONVERSATION_CHANNEL, CONVERSATION_STATUS } = require('../../config/constants');
const { phoneSchema } = require('../../utils/phone');

const listQuery = Joi.object({
  status: Joi.string().valid(...Object.values(CONVERSATION_STATUS)).optional(),
  channel: Joi.string().valid(...Object.values(CONVERSATION_CHANNEL)).optional(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(30),
});

const conversationIdParams = Joi.object({ conversationId: schemas.uuidParam });

const getConversationQuery = Joi.object({
  afterId: Joi.string().uuid({ version: 'uuidv4' }).optional(),
  limit: Joi.number().integer().min(1).max(200).default(200),
});

const replyBody = Joi.object({
  body: Joi.string().trim().min(1).max(4000).required(),
});

const handoffBody = Joi.object({
  takeOver: Joi.boolean().default(true),
});

const saveWhatsappBody = Joi.object({
  phoneNumberId: Joi.string().trim().min(5).max(40).required(),
  accessToken: Joi.string().trim().min(10).max(500).required(),
  appSecret: Joi.string().trim().max(200).allow('', null).optional(),
  wabaId: Joi.string().trim().max(40).allow('', null).optional(),
  displayNumber: phoneSchema(Joi).allow('', null).optional(),
  enabled: Joi.boolean().default(true),
});

const saveWebsiteBody = Joi.object({
  enabled: Joi.boolean().required(),
  origin: Joi.string().uri({ scheme: ['http', 'https'] }).allow('', null).optional(),
});

module.exports = {
  listQuery,
  conversationIdParams,
  getConversationQuery,
  replyBody,
  handoffBody,
  saveWhatsappBody,
  saveWebsiteBody,
};
