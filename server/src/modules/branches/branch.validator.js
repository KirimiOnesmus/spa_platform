'use strict';

const Joi = require('joi');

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
  locationType:            Joi.string().valid('branch', 'warehouse').default('branch'),
  address:                 Joi.string().trim().max(255).optional(),
  phone:                   Joi.string().trim().max(20).optional(),
  email:                   Joi.string().email().lowercase().trim().max(150).optional(),
  timezone:                Joi.string().max(50).default('Africa/Nairobi'),
  minAdvanceNoticeHours:   Joi.number().integer().min(0).max(72).default(2),
  maxAdvanceBookingDays:   Joi.number().integer().min(1).max(365).default(90),
  cancellationWindowHours: Joi.number().integer().min(0).max(168).default(24),
  isPublic:                Joi.boolean().default(true),
});

const updateBranch = Joi.object({
  name:                    Joi.string().trim().min(2).max(150),
  address:                 Joi.string().trim().max(255),
  phone:                   Joi.string().trim().max(20),
  email:                   Joi.string().email().lowercase().trim().max(150),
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
