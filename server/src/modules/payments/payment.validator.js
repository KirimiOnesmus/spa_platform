'use strict';

const Joi = require('joi');
const { schemas } = require('../../middleware/validateRequest');
const { PAYMENT_METHOD } = require('../../config/constants');

const createAccountBody = Joi.object({
    provider:    Joi.string().valid(...Object.values(PAYMENT_METHOD)).required(),
    accountName: Joi.string().trim().min(2).max(150).required(),
    credentials: Joi.object().required(),
  });

const listPaymentsQuery = Joi.object({
    status:        Joi.string().valid('pending','confirmed','refunded','failed').optional(),
    paymentMethod: Joi.string().valid(...Object.values(PAYMENT_METHOD)).optional(),
    branchId:      Joi.string().uuid().optional(),
    page:          Joi.number().integer().min(1).default(1),
    limit:         Joi.number().integer().min(1).max(100).default(20),
  });

const createPaymentBody = Joi.object({
    accountId:      Joi.string().uuid().optional(),
    referenceType:  Joi.string().valid('appointment','order').required(),
    referenceId:    Joi.string().uuid().required(),
    amount:         Joi.number().min(0).precision(2).required(),
    paymentMethod:  Joi.string().valid(...Object.values(PAYMENT_METHOD)).required(),
    paymentPurpose: Joi.string().valid('full','deposit','balance').default('full'),
    branchId:       Joi.string().uuid().optional(),
  });

const confirmPaymentParams = Joi.object({ paymentId: schemas.uuidParam });

const confirmPaymentBody = Joi.object({
    gatewayRef:      Joi.string().trim().max(255).optional(),
    gatewayResponse: Joi.object().optional(),
  });

const getPaymentsByReferenceParams = Joi.object({
    referenceType: Joi.string().valid('appointment','order').required(),
    referenceId:   schemas.uuidParam,
  });

module.exports = {
  createAccountBody,
  listPaymentsQuery,
  createPaymentBody,
  confirmPaymentParams,
  confirmPaymentBody,
  getPaymentsByReferenceParams,
};
