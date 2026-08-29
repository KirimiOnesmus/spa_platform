'use strict';

const Joi = require('joi');
const { schemas } = require('../../middleware/validateRequest');

const providers = ['mpesa', 'kcb', 'equity', 'im_bank', 'cash'];
const environments = ['sandbox', 'production'];

const providerConfigIdParam = Joi.object({ providerConfigId: schemas.uuidParam });

const upsertProviderConfigBody = Joi.object({
  provider: Joi.string().valid(...providers).required(),
  environment: Joi.string().valid(...environments).required(),
  status: Joi.string().valid('active', 'inactive').required(),
  credentials: Joi.object().optional(),
  webhookSecret: Joi.string().max(500).allow('', null).optional(),
}).min(3);

module.exports = { providerConfigIdParam, upsertProviderConfigBody };
