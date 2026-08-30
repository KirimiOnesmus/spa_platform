'use strict';

const Joi = require('joi');
const { LIMITS }  = require('../../config/constants');
const { ALL_API_SCOPES } = require('../../config/apiScopes');

const scopeList = Joi.array()
  .items(Joi.string().valid(...ALL_API_SCOPES))
  .max(ALL_API_SCOPES.length)
  .messages({ 'any.only': 'Unknown API scope' });

const originList = Joi.array().items(Joi.string().uri({ scheme: ['http', 'https'] })).max(20);

const createApiClient = Joi.object({
  tenantId:       Joi.string().uuid({ version: 'uuidv4' }).required(),
  name:           Joi.string().trim().min(2).max(LIMITS.NAME_MAX_LENGTH).required(),
  environment:    Joi.string().valid('production', 'sandbox').default('production'),
  allowedOrigins: originList.default([]),
  scopes:         scopeList.default([]),
});

const updateApiClient = Joi.object({
  name:           Joi.string().trim().min(2).max(LIMITS.NAME_MAX_LENGTH),
  environment:    Joi.string().valid('production', 'sandbox'),
  allowedOrigins: originList,
  scopes:         scopeList,
}).min(1);

module.exports = { createApiClient, updateApiClient };
