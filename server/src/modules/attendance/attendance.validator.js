'use strict';

const Joi = require('joi');
const { schemas } = require('../../middleware/validateRequest');
const { SHIFT_STATUS } = require('../../config/constants');

const uuid = Joi.string().uuid({ version: 'uuidv4' });

const scanBody = Joi.object({
  token: Joi.string().trim().min(16).max(128).required(),
});

const shiftIdParams = Joi.object({
  shiftId: schemas.uuidParam,
});

const listShiftsQuery = schemas.paginationQuery.keys({
  branchId: uuid.optional(),
  userId:   uuid.optional(),
  status:   Joi.string().valid(...Object.values(SHIFT_STATUS)).optional(),
  from:     Joi.date().iso().optional(),
  to:       Joi.date().iso().optional(),
});

const editShiftBody = Joi.object({
  clockInAt:  Joi.date().iso().optional(),
  clockOutAt: Joi.date().iso().optional(),
  editReason: Joi.string().trim().min(3).max(500).required(),
}).or('clockInAt', 'clockOutAt');

module.exports = {
  scanBody,
  shiftIdParams,
  listShiftsQuery,
  editShiftBody,
};
