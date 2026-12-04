'use strict';

const Joi = require('joi');
const { schemas } = require('../../middleware/validateRequest');

const listPromotionsQuery = Joi.object({
    activeOnly: Joi.boolean().default(false),
    search:     Joi.string().trim().max(150).allow('').optional(),
    page:       Joi.number().integer().min(1).default(1),
    limit:      Joi.number().integer().min(1).max(100).default(20),
  });

const getPromotionParams = Joi.object({ promotionId: schemas.uuidParam });

const getPromotionStatsParams = Joi.object({ promotionId: schemas.uuidParam });

const createPromotionBody = Joi.object({
    name:             Joi.string().trim().min(2).max(150).required(),
    description:      Joi.string().trim().max(1000).optional(),
    promoCode:        Joi.string().trim().uppercase().alphanum().max(50).optional(),
    branchId:         Joi.string().uuid().optional(),
    discountType:     Joi.string().valid('percentage','fixed','free_service').required(),
    discountValue:    Joi.number().min(0).precision(2).when('discountType', { is: 'percentage', then: Joi.number().max(100) }).required(),
    minOrderAmount:   Joi.number().min(0).precision(2).optional(),
    maxDiscountCap:   Joi.number().min(0).precision(2).optional(),
    usageLimit:       Joi.number().integer().min(1).optional(),
    perCustomerLimit: Joi.number().integer().min(1).optional(),
    appliesTo:        Joi.string().valid('all','services','products','appointments','orders').default('all'),
    validFrom:        Joi.string().isoDate().required(),
    validTo:          Joi.string().isoDate().required(),
    serviceIds:       Joi.array().items(Joi.string().uuid()).optional(),
    productIds:       Joi.array().items(Joi.string().uuid()).optional(),
    tenantCustomerId: Joi.string().uuid().optional(),
  });

const updatePromotionParams = Joi.object({ promotionId: schemas.uuidParam });

const updatePromotionBody = Joi.object({
    name:             Joi.string().trim().min(2).max(150),
    description:      Joi.string().trim().max(1000),
    discountValue:    Joi.number().min(0).precision(2),
    minOrderAmount:   Joi.number().min(0).precision(2).allow(null),
    maxDiscountCap:   Joi.number().min(0).precision(2).allow(null),
    usageLimit:       Joi.number().integer().min(1).allow(null),
    perCustomerLimit: Joi.number().integer().min(1).allow(null),
    validFrom:        Joi.string().isoDate(),
    validTo:          Joi.string().isoDate(),
    isActive:         Joi.boolean(),
  }).min(1);

const validatePromotionBody = Joi.object({
    promoCode:        Joi.string().trim().max(50).required(),
    tenantCustomerId: Joi.string().uuid().required(),
    amount:           Joi.number().min(0).precision(2).required(),
    appliesTo:        Joi.string().valid('appointments','orders').required(),
  });

module.exports = {
  listPromotionsQuery,
  getPromotionParams,
  getPromotionStatsParams,
  createPromotionBody,
  updatePromotionParams,
  updatePromotionBody,
  validatePromotionBody,
};
