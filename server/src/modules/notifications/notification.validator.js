'use strict';

const Joi = require('joi');
const { schemas } = require('../../middleware/validateRequest');
const { CHANNELS, TEMPLATE_KEYS } = require('../../config/notifications');

const listHistoryQuery = Joi.object({
    channel:       Joi.string().valid(...Object.values(CHANNELS)).optional(),
    status:        Joi.string().valid('pending','sent','failed','cancelled').optional(),
    recipientType: Joi.string().valid('customer','user').optional(),
    page:          Joi.number().integer().min(1).default(1),
    limit:         Joi.number().integer().min(1).max(100).default(20),
  });

const getTemplateParams = Joi.object({ templateId: schemas.uuidParam });

const createTemplateBody = Joi.object({
    templateKey: Joi.string().valid(...Object.values(TEMPLATE_KEYS)).required(),
    channel:     Joi.string().valid(...Object.values(CHANNELS)).required(),
    language:    Joi.string().max(10).default('en'),
    subject:     Joi.string().trim().max(255).optional(),
    body:        Joi.string().trim().min(5).max(2000).required(),
  });

const updateTemplateParams = Joi.object({ templateId: schemas.uuidParam });

const updateTemplateBody = Joi.object({
    subject:  Joi.string().trim().max(255).allow(null),
    body:     Joi.string().trim().min(5).max(2000),
    isActive: Joi.boolean(),
  }).min(1);

const saveSmsCredentialsBody = Joi.object({
    apiKey:    Joi.string().trim().required(),
    username:  Joi.string().trim().required(),
    senderId:  Joi.string().trim().max(11).optional(),
  });

const saveEmailCredentialsBody = Joi.object({
    host:      Joi.string().trim().required(),
    port:      Joi.number().integer().min(1).max(65535).default(587),
    secure:    Joi.boolean().default(false),
    user:      Joi.string().trim().required(),
    password:  Joi.string().required(),
    fromName:  Joi.string().trim().max(100).required(),
    fromEmail: Joi.string().email().lowercase().trim().required(),
  });

const composeInboxBody = Joi.object({
  audience: Joi.string().valid('user', 'tenant', 'platform').optional(),
  recipientUserId: Joi.string().uuid().optional(),
  tenantId: Joi.string().uuid().optional(),
  title: Joi.string().trim().min(2).max(200).required(),
  body: Joi.string().trim().min(1).max(4000).required(),
  link: Joi.string().trim().max(500).allow('', null).optional(),
});

const inboxMessageParams = Joi.object({ messageId: schemas.uuidParam });

const listInboxQuery = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(30),
});

module.exports = {
  listHistoryQuery,
  getTemplateParams,
  createTemplateBody,
  updateTemplateParams,
  updateTemplateBody,
  saveSmsCredentialsBody,
  saveEmailCredentialsBody,
  composeInboxBody,
  inboxMessageParams,
  listInboxQuery,
};
