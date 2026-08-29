'use strict';

const Joi = require('joi');

const updateTenant = Joi.object({
  name:            Joi.string().trim().min(2).max(150),
  primaryColor:    Joi.string().pattern(/^#[0-9A-Fa-f]{6}$/).optional(),
  secondaryColor:  Joi.string().pattern(/^#[0-9A-Fa-f]{6}$/).optional(),
  defaultTimezone: Joi.string().max(50).optional(),
}).min(1);

module.exports = {
  updateTenant,
};
