'use strict';

const Joi = require('joi');

const getBookingByTokenParams = Joi.object({ token: Joi.string().hex().length(64).required() });

const getOrderByTokenParams = Joi.object({ token: Joi.string().hex().length(64).required() });

const submitRatingParams = Joi.object({ token: Joi.string().hex().length(64).required() });

const submitRatingBody = Joi.object({
    score:   Joi.number().integer().min(1).max(5).required(),
    comment: Joi.string().trim().max(1000).optional(),
  });

const getCatalogueParams = Joi.object({ slug: Joi.string().trim().min(2).max(80).required() });

const confirmReceiptBody = Joi.object({
  code: Joi.string().trim().min(1).max(80).required(),
  action: Joi.string().valid('complete', 'return').default('complete'),
  score: Joi.number().integer().min(1).max(5).optional(),
  comment: Joi.string().trim().max(1000).optional(),
});

module.exports = {
  getBookingByTokenParams,
  getOrderByTokenParams,
  submitRatingParams,
  submitRatingBody,
  confirmReceiptBody,
  getCatalogueParams,
};
