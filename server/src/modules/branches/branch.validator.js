'use strict';

const Joi = require('joi');
const { BRANCH_TYPE } = require('../../config/constants');

const LOCATION_TYPES = Object.values(BRANCH_TYPE);
const HOLIDAY_COUNTRIES = ['KE', 'UG', 'TZ', 'RW', 'ZA', 'GB', 'US', 'CA'];

const imageUrl = Joi.string().max(400000).allow('', null)
  .custom((value, helpers) => {
    if (!value) return value;
    if (value.startsWith('data:image/') || /^https?:\/\//i.test(value)) return value;
    return helpers.error('any.invalid');
  })
  .messages({ 'any.invalid': 'Banner must be an uploaded image or URL' });

const dayHours = Joi.object({
  open: Joi.string().pattern(/^([01]\d|2[0-3]):[0-5]\d$/),
  close: Joi.string().pattern(/^([01]\d|2[0-3]):[0-5]\d$/),
  closed: Joi.boolean().default(false),
});

const openingHours = Joi.object({
  holidayCountry: Joi.string().uppercase().valid(...HOLIDAY_COUNTRIES).default('KE'),
  mon: dayHours,
  tue: dayHours,
  wed: dayHours,
  thu: dayHours,
  fri: dayHours,
  sat: dayHours,
  sun: dayHours,
}).optional();

const branchIdParam = Joi.object({
  branchId: Joi.string().uuid().required(),
});

const listBranchesQuery = Joi.object({
  page:  Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  scope: Joi.string().valid('assigned', 'tenant').default('assigned'),
});

const createBranch = Joi.object({
  name:                    Joi.string().trim().min(2).max(150).required(),
  locationType:            Joi.string().valid(...LOCATION_TYPES).default(BRANCH_TYPE.BRANCH),
  address:                 Joi.string().trim().max(255).optional().allow('', null),
  town:                    Joi.string().trim().max(100).optional().allow('', null),
  phone:                   Joi.string().trim().max(20).optional().allow('', null),
  email:                   Joi.string().email().lowercase().trim().max(150).optional().allow('', null),
  description:             Joi.string().trim().max(2000).optional().allow('', null),
  imageUrl:                imageUrl,
  openingHours:            openingHours,
  timezone:                Joi.string().max(50).default('Africa/Nairobi'),
  minAdvanceNoticeHours:   Joi.number().integer().min(0).max(72).default(2),
  maxAdvanceBookingDays:   Joi.number().integer().min(1).max(365).default(90),
  cancellationWindowHours: Joi.number().integer().min(0).max(168).default(24),
  isPublic:                Joi.boolean().default(true),
});

const updateBranch = Joi.object({
  name:                    Joi.string().trim().min(2).max(150),
  locationType:            Joi.string().valid(...LOCATION_TYPES),
  address:                 Joi.string().trim().max(255).allow('', null),
  town:                    Joi.string().trim().max(100).allow('', null),
  phone:                   Joi.string().trim().max(20).allow('', null),
  email:                   Joi.string().email().lowercase().trim().max(150).allow('', null),
  description:             Joi.string().trim().max(2000).allow('', null),
  imageUrl:                imageUrl,
  openingHours:            openingHours,
  timezone:                Joi.string().max(50),
  minAdvanceNoticeHours:   Joi.number().integer().min(0).max(72),
  maxAdvanceBookingDays:   Joi.number().integer().min(1).max(365),
  cancellationWindowHours: Joi.number().integer().min(0).max(168),
  isPublic:                Joi.boolean(),
}).min(1);

module.exports = {
  branchIdParam,
  listBranchesQuery,
  createBranch,
  updateBranch,
};
