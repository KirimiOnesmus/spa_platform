'use strict';

const Joi = require('joi');

const ROLES = ['system_admin', 'owner', 'manager', 'dispatch_officer', 'staff'];

const userIdParam = Joi.object({
  userId: Joi.string().uuid().required(),
});

const listUsersQuery = Joi.object({
  search: Joi.string().trim().max(150).allow('').default(''),
  role: Joi.string().valid(...ROLES).optional(),
  tenantId: Joi.string().uuid().optional(),
  status: Joi.string().valid('active', 'inactive', 'suspended').optional(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});

const createUserBody = Joi.object({
  name: Joi.string().trim().min(2).max(150).required(),
  email: Joi.string().email().lowercase().trim().max(150).required(),
  phone: Joi.string().trim().max(20).allow('', null),
  role: Joi.string().valid(...ROLES).required(),
  tenantId: Joi.string().uuid().allow(null),
  branchIds: Joi.array().items(Joi.string().uuid()).unique().default([]),
});

const updateUserBody = Joi.object({
  name: Joi.string().trim().min(2).max(150),
  phone: Joi.string().trim().max(20).allow('', null),
  status: Joi.string().valid('active', 'inactive', 'suspended'),
  role: Joi.string().valid(...ROLES),
  tenantId: Joi.string().uuid().allow(null),
  branchIds: Joi.array().items(Joi.string().uuid()).unique(),
}).min(1);

const resetPasswordBody = Joi.object({}).max(0);

module.exports = {
  userIdParam,
  listUsersQuery,
  createUserBody,
  updateUserBody,
  resetPasswordBody,
};
