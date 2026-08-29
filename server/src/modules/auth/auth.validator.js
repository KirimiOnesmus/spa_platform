'use strict';

const Joi = require('joi');
const { schemas } = require('../../middleware/validateRequest');
const { LIMITS }  = require('../../config/constants');

const login = Joi.object({
  email:    schemas.email.required(),
  password: Joi.string().max(LIMITS.PASSWORD_MAX_LENGTH).required(),
});

const refreshToken = Joi.object({
  refreshToken: Joi.string().hex().length(64).required()
    .messages({ 'string.length': 'Invalid refresh token' }),
});

const setupTotp = Joi.object({
  // No body required — generates secret for the authenticated user
});

const verifyTotp = Joi.object({
  code: schemas.totpCode,
});

const verifyMfa = Joi.object({
  mfaPendingToken: Joi.string().hex().length(32).required(),
  code: schemas.totpCode,
});

const changePassword = Joi.object({
  currentPassword: Joi.string().max(LIMITS.PASSWORD_MAX_LENGTH).required(),
  newPassword:     schemas.password.required(),
  confirmPassword: Joi.valid(Joi.ref('newPassword')).required()
    .messages({ 'any.only': 'Passwords do not match' }),
});

const requestPasswordReset = Joi.object({
  email: schemas.email.required(),
});

const resetPassword = Joi.object({
  token:           Joi.string().hex().length(64).required(),
  newPassword:     schemas.password.required(),
  confirmPassword: Joi.valid(Joi.ref('newPassword')).required()
    .messages({ 'any.only': 'Passwords do not match' }),
});

module.exports = {
  login,
  refreshToken,
  setupTotp,
  verifyTotp,
  verifyMfa,
  changePassword,
  requestPasswordReset,
  resetPassword,
};
