'use strict';

const Joi = require('joi');

const getBookingByTokenParams = Joi.object({ token: Joi.string().hex().length(64).required() });

const getOrderByTokenParams = Joi.object({ token: Joi.string().hex().length(64).required() });

const submitRatingParams = Joi.object({ token: Joi.string().hex().length(64).required() });

const submitRatingBody = Joi.object({
    score:   Joi.number().integer().min(1).max(5).required(),
    comment: Joi.string().trim().max(1000).optional(),
  });

module.exports = {
  getBookingByTokenParams,
  getOrderByTokenParams,
  submitRatingParams,
  submitRatingBody,
};
