'use strict';

const Joi = require('joi');
const { schemas } = require('../../middleware/validateRequest');

const uuid = Joi.string().uuid({ version: 'uuidv4' });
const time = Joi.string().pattern(/^\d{2}:\d{2}(:\d{2})?$/);

const listStaffServicesQuery = Joi.object({
  userId: uuid.optional(),
  branchId: uuid.optional(),
  serviceId: uuid.optional(),
  status: Joi.string().valid('active', 'inactive').optional(),
  tenantId: uuid.optional(),
});

const assignStaffServiceBody = Joi.object({
  userId: uuid.required(),
  branchId: uuid.required(),
  serviceId: uuid.required(),
  durationOverrideMinutes: Joi.number().integer().min(5).max(480).allow(null).optional(),
  priceOverrideKes: Joi.number().min(0).precision(2).allow(null).optional(),
});

const staffServiceIdParams = Joi.object({ staffServiceId: schemas.uuidParam });

const updateStaffServiceBody = Joi.object({
  status: Joi.string().valid('active', 'inactive'),
  durationOverrideMinutes: Joi.number().integer().min(5).max(480).allow(null),
  priceOverrideKes: Joi.number().min(0).precision(2).allow(null),
}).min(1);

const listSchedulesQuery = Joi.object({
  userId: uuid.optional(),
  branchId: uuid.optional(),
  tenantId: uuid.optional(),
});

const createScheduleBody = Joi.object({
  userId: uuid.required(),
  branchId: uuid.required(),
  weekday: Joi.number().integer().min(0).max(6).required(),
  startTime: time.required(),
  endTime: time.required(),
});

const scheduleIdParams = Joi.object({ scheduleId: schemas.uuidParam });

const listTimeOffQuery = Joi.object({
  userId: uuid.optional(),
  branchId: uuid.optional(),
  tenantId: uuid.optional(),
});

const createTimeOffBody = Joi.object({
  userId: uuid.required(),
  branchId: uuid.allow(null).optional(),
  startsAt: Joi.date().required(),
  endsAt: Joi.date().required(),
  reason: Joi.string().trim().max(255).allow('', null).optional(),
});

const timeOffIdParams = Joi.object({ timeOffId: schemas.uuidParam });

module.exports = {
  listStaffServicesQuery,
  assignStaffServiceBody,
  staffServiceIdParams,
  updateStaffServiceBody,
  listSchedulesQuery,
  createScheduleBody,
  scheduleIdParams,
  listTimeOffQuery,
  createTimeOffBody,
  timeOffIdParams,
};
