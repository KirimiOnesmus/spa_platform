'use strict';

const Joi = require('joi');
const { schemas } = require('../../middleware/validateRequest');

const imageUrl = Joi.string().max(400000).allow('', null)
  .custom((value, helpers) => {
    if (!value) return value;
    if (value.startsWith('data:image/') || /^https?:\/\//i.test(value)) return value;
    return helpers.error('any.invalid');
  })
  .messages({ 'any.invalid': 'Image must be an uploaded image or URL' });

const createCategoryBody = Joi.object({
    name:         Joi.string().trim().min(2).max(150).required(),
    description:  Joi.string().trim().max(500).optional(),
    displayOrder: Joi.number().integer().min(0).default(0),
  });

const listServicesQuery = Joi.object({
    categoryId: Joi.string().uuid().optional(),
    activeOnly: Joi.boolean().default(true),
    search:     Joi.string().trim().max(150).allow('').optional(),
    page:       Joi.number().integer().min(1).default(1),
    limit:      Joi.number().integer().min(1).max(100).default(20),
  });

const getServiceParams = Joi.object({ serviceId: schemas.uuidParam });

const createServiceBody = Joi.object({
    name:             Joi.string().trim().min(2).max(150).required(),
    categoryId:       Joi.string().uuid().optional(),
    description:      Joi.string().trim().max(2000).optional(),
    imageUrl,
    durationMinutes:  Joi.number().integer().min(5).max(480).required(),
    basePrice:        Joi.number().min(0).precision(2).required(),
    depositRequired:  Joi.boolean().default(false),
    depositAmount:    Joi.when('depositRequired', { is: true, then: Joi.number().min(0).precision(2).required(), otherwise: Joi.optional() }),
    displayOrder:     Joi.number().integer().min(0).default(0),
    branchIds:        Joi.array().items(Joi.string().uuid()).default([]),
  });

const updateServiceParams = Joi.object({ serviceId: schemas.uuidParam });

const updateServiceBody = Joi.object({
    name:            Joi.string().trim().min(2).max(150),
    description:     Joi.string().trim().max(2000).allow('', null),
    imageUrl,
    durationMinutes: Joi.number().integer().min(5).max(480),
    basePrice:       Joi.number().min(0).precision(2),
    depositRequired: Joi.boolean(),
    depositAmount:   Joi.number().min(0).precision(2),
    displayOrder:    Joi.number().integer().min(0),
    isActive:        Joi.boolean(),
    categoryId:      Joi.string().uuid().allow(null),
    branchIds:       Joi.array().items(Joi.string().uuid()).unique(),
  }).min(1);

const assignServiceToBranchParams = Joi.object({ serviceId: schemas.uuidParam, branchId: schemas.uuidParam });

const assignServiceToBranchBody = Joi.object({
    customPrice:    Joi.number().min(0).precision(2).optional(),
    customDuration: Joi.number().integer().min(5).max(480).optional(),
  });

module.exports = {
  createCategoryBody,
  listServicesQuery,
  getServiceParams,
  createServiceBody,
  updateServiceParams,
  updateServiceBody,
  assignServiceToBranchParams,
  assignServiceToBranchBody,
};
