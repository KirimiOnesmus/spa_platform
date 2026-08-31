'use strict';
const Joi = require('joi');
const { schemas } = require('../../middleware/validateRequest');

const providers = ['mpesa', 'kcb', 'equity', 'im_bank', 'cash'];

const listAccountsQuery = Joi.object({
  tenantId: schemas.uuidParam.optional().allow(''),
  provider: Joi.string().valid(...providers).optional().allow(''),
  status: Joi.string().valid('active', 'inactive').optional().allow(''),
  search: Joi.string().trim().max(100).allow('').optional(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(25),
});

const createAccountBody = Joi.object({
  tenantId: schemas.uuidParam.required(),
  branchId: schemas.uuidParam.optional().allow(null),
  provider: Joi.string().valid(...providers).required(),
  accountName: Joi.string().trim().min(2).max(150).required(),
  merchantReference: Joi.string().trim().max(150).allow('', null).optional(),
  isDefault: Joi.boolean().default(false),
  credentials: Joi.object().required(),
});

const updateAccountBody = Joi.object({
  branchId: schemas.uuidParam.optional().allow(null),
  provider: Joi.string().valid(...providers).optional().allow(''),
  accountName: Joi.string().trim().min(2).max(150).optional(),
  merchantReference: Joi.string().trim().max(150).allow('', null).optional(),
  isDefault: Joi.boolean().optional(),
  isActive: Joi.boolean().optional(),
  verificationStatus: Joi.string().valid('unverified', 'verified', 'rejected').optional(),
  credentials: Joi.object().optional(),
}).min(1);

module.exports = { listAccountsQuery, createAccountBody, updateAccountBody, accountIdParam: Joi.object({ accountId: schemas.uuidParam }) };
