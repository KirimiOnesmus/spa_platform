'use strict';

const Joi = require('joi');
const { schemas } = require('../../middleware/validateRequest');
const { ROLES } = require('../../config/constants');

const listUsersQuery = Joi.object({
  role:   Joi.string().valid(...Object.values(ROLES).filter((r) => r !== ROLES.SYSTEM_ADMIN)).optional(),
  status: Joi.string().valid('active', 'inactive', 'suspended').optional(),
  page:   Joi.number().integer().min(1).default(1),
  limit:  Joi.number().integer().min(1).max(100).default(20),
});

const userIdParam = Joi.object({
  userId: schemas.uuidParam,
});

const createUser = Joi.object({
  name:      schemas.name.required(),
  email:     schemas.email.required(),
  phone:     schemas.phone.optional(),
  role:      Joi.string()
               .valid(ROLES.MANAGER, ROLES.STAFF, ROLES.DISPATCH_OFFICER)
               .required(),
  password:  schemas.password.required(),
  branchIds: Joi.array().items(Joi.string().uuid()).min(1).optional(),
});

const updateUserParams = Joi.object({
  userId: schemas.uuidParam,
});

const updateUserBody = Joi.object({
  name:   schemas.name.optional(),
  phone:  schemas.phone.optional(),
  status: Joi.string().valid('active', 'inactive', 'suspended').optional(),
}).min(1);

const assignBranchParams = Joi.object({
  userId: schemas.uuidParam,
});

const assignBranchBody = Joi.object({
  branchId: Joi.string().uuid().required(),
});

const removeBranchParams = Joi.object({
  userId:   schemas.uuidParam,
  branchId: schemas.uuidParam,
});

const deactivateUserParams = Joi.object({
  userId: schemas.uuidParam,
});

module.exports = {
  listUsersQuery,
  userIdParam,
  createUser,
  updateUserParams,
  updateUserBody,
  assignBranchParams,
  assignBranchBody,
  removeBranchParams,
  deactivateUserParams,
};
