'use strict';

const Joi = require('joi');
const { schemas } = require('../../middleware/validateRequest');
const { ROLES } = require('../../config/constants');

const listUsersQuery = Joi.object({
  role:   Joi.string().valid(...Object.values(ROLES).filter((r) => r !== ROLES.SYSTEM_ADMIN)).optional(),
  status: Joi.string().valid('active', 'inactive', 'suspended').optional(),
  search: Joi.string().trim().max(150).allow('').optional(),
  excludeRole: Joi.string().valid(...Object.values(ROLES).filter((r) => r !== ROLES.SYSTEM_ADMIN)).optional(),
  page:   Joi.number().integer().min(1).default(1),
  limit:  Joi.number().integer().min(1).max(100).default(20),
});

const userIdParam = Joi.object({
  userId: schemas.uuidParam,
});

const photoUrl = Joi.string().max(400000).allow('', null)
  .custom((value, helpers) => {
    if (!value) return value;
    if (value.startsWith('data:image/') || /^https?:\/\//i.test(value)) return value;
    return helpers.error('any.invalid');
  })
  .messages({ 'any.invalid': 'Photo must be an image URL or an uploaded image' });

const createUser = Joi.object({
  name:      schemas.name.required(),
  email:     schemas.email.required(),
  phone:     schemas.phone.optional(),
  role:      Joi.string()
               .valid(ROLES.MANAGER, ROLES.STAFF, ROLES.DISPATCH_OFFICER)
               .required(),
  password:  schemas.password.required(),
  jobTitle:  Joi.string().trim().max(150).allow('', null).optional(),
  photoUrl,
  branchIds: Joi.array().items(Joi.string().uuid()).min(1).optional(),
});

const updateUserParams = Joi.object({
  userId: schemas.uuidParam,
});

const updateUserBody = Joi.object({
  name:     schemas.name.optional(),
  phone:    schemas.phone.optional(),
  status:   Joi.string().valid('active', 'inactive', 'suspended').optional(),
  jobTitle: Joi.string().trim().max(150).allow('', null).optional(),
  photoUrl,
  role:     Joi.string().valid(ROLES.MANAGER, ROLES.STAFF, ROLES.DISPATCH_OFFICER).optional(),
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
