'use strict';

const Joi = require('joi');
const { schemas } = require('../../middleware/validateRequest');
const { PACKAGE_TYPE } = require('../../config/constants');

const imageUrl = Joi.string().max(400000).allow('', null)
  .custom((value, helpers) => {
    if (!value) return value;
    if (value.startsWith('data:image/') || /^https?:\/\//i.test(value)) return value;
    return helpers.error('any.invalid');
  })
  .messages({ 'any.invalid': 'Image must be an uploaded image or URL' });

const listPackagesQuery = Joi.object({
  activeOnly: Joi.boolean().default(false),
  branchId: Joi.string().uuid().optional(),
  search: Joi.string().trim().max(150).allow('').optional(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(50),
});

const packageIdParam = Joi.object({ packageId: schemas.uuidParam });

const createPackageBody = Joi.object({
  name: Joi.string().trim().min(2).max(150).required(),
  packageType: Joi.string().valid(...Object.values(PACKAGE_TYPE)).default(PACKAGE_TYPE.OTHER),
  description: Joi.string().trim().max(2000).allow('', null).optional(),
  imageUrl,
  price: Joi.number().min(0).precision(2).required(),
  durationMinutes: Joi.number().integer().min(5).max(1440).optional(),
  isPublic: Joi.boolean().default(true),
  displayOrder: Joi.number().integer().min(0).default(0),
  branchId: Joi.string().uuid().allow(null).optional(),
  serviceIds: Joi.array().items(Joi.string().uuid()).default([]),
});

const updatePackageBody = Joi.object({
  name: Joi.string().trim().min(2).max(150),
  packageType: Joi.string().valid(...Object.values(PACKAGE_TYPE)),
  description: Joi.string().trim().max(2000).allow('', null),
  imageUrl,
  price: Joi.number().min(0).precision(2),
  durationMinutes: Joi.number().integer().min(5).max(1440).allow(null),
  isPublic: Joi.boolean(),
  isActive: Joi.boolean(),
  displayOrder: Joi.number().integer().min(0),
  branchId: Joi.string().uuid().allow(null),
  serviceIds: Joi.array().items(Joi.string().uuid()),
}).min(1);

module.exports = { listPackagesQuery, packageIdParam, createPackageBody, updatePackageBody };
