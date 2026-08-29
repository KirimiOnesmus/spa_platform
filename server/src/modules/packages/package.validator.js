'use strict';

const Joi = require('joi');
const { schemas } = require('../../middleware/validateRequest');

const listInquiriesQuery = Joi.object({
    status:     Joi.string().valid('pending','quoted','accepted','deposit_paid','confirmed','completed','cancelled').optional(),
    branchId:   Joi.string().uuid().optional(),
    assignedTo: Joi.string().uuid().optional(),
    page:       Joi.number().integer().min(1).default(1),
    limit:      Joi.number().integer().min(1).max(100).default(20),
  });

const getInquiryParams = Joi.object({ inquiryId: schemas.uuidParam });

const createInquiryBody = Joi.object({
    customerPhone:    Joi.string().trim().max(20).required(),
    customerName:     Joi.string().trim().max(150).required(),
    customerEmail:    Joi.string().email().lowercase().trim().max(150).optional(),
    branchId:         Joi.string().uuid().optional(),
    title:            Joi.string().trim().min(2).max(200).required(),
    description:      Joi.string().trim().max(2000).optional(),
    notes:            Joi.string().trim().max(2000).optional(),
    assignedTo:       Joi.string().uuid().optional(),
    services:         Joi.array().items(Joi.object({
      serviceId: Joi.string().uuid().required(),
      quantity:  Joi.number().integer().min(1).default(1),
      notes:     Joi.string().trim().max(500).optional(),
    })).optional(),
  });

const quoteInquiryParams = Joi.object({ inquiryId: schemas.uuidParam });

const quoteInquiryBody = Joi.object({
    quotedPrice:     Joi.number().min(0).precision(2).required(),
    depositRequired: Joi.number().min(0).precision(2).optional(),
    expiresAt:       Joi.string().isoDate().optional(),
    notes:           Joi.string().trim().max(2000).optional(),
  });

const autoQuoteInquiryParams = Joi.object({ inquiryId: schemas.uuidParam });

const autoQuoteInquiryBody = Joi.object({
    date:     Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required(),
    time:     Joi.string().pattern(/^\d{2}:\d{2}(:\d{2})?$/).required(),
    branchId: Joi.string().uuid().required(),
  });

const updateInquiryStatusParams = Joi.object({ inquiryId: schemas.uuidParam });

const updateInquiryStatusBody = Joi.object({
    status: Joi.string().valid('accepted','deposit_paid','confirmed','completed','cancelled').required(),
    notes:  Joi.string().trim().max(2000).optional(),
    scheduledDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
    scheduledTime: Joi.string().pattern(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
    finalPrice:    Joi.number().min(0).precision(2).optional(),
  });

const assignInquiryParams = Joi.object({ inquiryId: schemas.uuidParam });

const assignInquiryBody = Joi.object({ assignedTo: Joi.string().uuid().required() });

module.exports = {
  listInquiriesQuery,
  getInquiryParams,
  createInquiryBody,
  quoteInquiryParams,
  quoteInquiryBody,
  autoQuoteInquiryParams,
  autoQuoteInquiryBody,
  updateInquiryStatusParams,
  updateInquiryStatusBody,
  assignInquiryParams,
  assignInquiryBody,
};
