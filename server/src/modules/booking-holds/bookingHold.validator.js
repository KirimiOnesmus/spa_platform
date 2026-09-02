'use strict';

const Joi = require('joi');
const { schemas } = require('../../middleware/validateRequest');

const uuid = Joi.string().uuid({ version: 'uuidv4' });
const date = Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/);
const time = Joi.string().pattern(/^\d{2}:\d{2}(:\d{2})?$/);

const listHoldsQuery = Joi.object({
  branchId: uuid.optional(),
  staffId: uuid.optional(),
  tenantId: uuid.optional(),
});

const createHoldBody = Joi.object({
  branchId: uuid.required(),
  serviceId: uuid.required(),
  staffId: uuid.required(),
  scheduledDate: date.required(),
  scheduledTime: time.required(),
  durationMinutes: Joi.number().integer().min(5).max(480).optional(),
  tenantCustomerId: uuid.optional(),
  customerName: Joi.string().trim().max(150).optional(),
  customerPhone: schemas.phone.optional(),
  customerEmail: Joi.string().email().lowercase().trim().max(150).optional(),
});

const holdIdParams = Joi.object({ holdId: schemas.uuidParam });

const stkBody = Joi.object({
  phone: schemas.phone.required(),
  customerName: Joi.string().trim().max(150).optional(),
  amount: Joi.number().min(1).precision(2).optional(),
});

module.exports = { listHoldsQuery, createHoldBody, holdIdParams, stkBody };
