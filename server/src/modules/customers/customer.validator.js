'use strict';

const Joi = require('joi');
const { schemas } = require('../../middleware/validateRequest');

const listCustomersQuery = Joi.object({
    search: Joi.string().trim().min(1).max(100).allow('').optional(),
    status: Joi.string().valid('active','blocked','deleted').optional(),
    page:   Joi.number().integer().min(1).default(1),
    limit:  Joi.number().integer().min(1).max(100).default(20),
  });

const getCustomerParams = Joi.object({ tenantCustomerId: schemas.uuidParam });

const getCustomerHistoryParams = Joi.object({ tenantCustomerId: schemas.uuidParam });

const getCustomerHistoryQuery = Joi.object({ page: Joi.number().integer().min(1).default(1), limit: Joi.number().integer().min(1).max(50).default(10) });

const createCustomerBody = Joi.object({
    name:              schemas.name.required(),
    phone:             schemas.phone.required(),
    email:             schemas.email.optional(),
    marketingConsent:  Joi.boolean().default(false),
  });

const updateCustomerParams = Joi.object({ tenantCustomerId: schemas.uuidParam });

const updateCustomerBody = Joi.object({
    status:           Joi.string().valid('active','blocked'),
    marketingConsent: Joi.boolean(),
    notes:            Joi.string().trim().max(2000),
  }).min(1);

const rewardCustomerBody = Joi.object({
    discountType:  Joi.string().valid('percentage','fixed').required(),
    discountValue: Joi.number().min(0).precision(2).required(),
    validDays:     Joi.number().integer().min(1).max(365).default(30),
    message:       Joi.string().trim().max(500).optional(),
    channels:      Joi.array().items(Joi.string().valid('sms','email','whatsapp')).min(1).default(['sms']),
  });

module.exports = {
  listCustomersQuery,
  getCustomerParams,
  getCustomerHistoryParams,
  getCustomerHistoryQuery,
  createCustomerBody,
  updateCustomerParams,
  updateCustomerBody,
  rewardCustomerBody,
};
