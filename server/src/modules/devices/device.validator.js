'use strict';

const Joi = require('joi');
const { schemas } = require('../../middleware/validateRequest');
const { ATTENDANCE_DEVICE_STATUS } = require('../../config/constants');

const uuid = Joi.string().uuid({ version: 'uuidv4' });

const provisionDeviceBody = Joi.object({
  branchId: uuid.required(),
  name:     schemas.name.required(),
});

const deviceIdParams = Joi.object({
  deviceId: schemas.uuidParam,
});

const listDevicesQuery = schemas.paginationQuery.keys({
  branchId: uuid.optional(),
  status:   Joi.string().valid(...Object.values(ATTENDANCE_DEVICE_STATUS)).optional(),
  search:   Joi.string().trim().max(150).allow('').optional(),
  tenantId: uuid.optional(),
});

module.exports = {
  provisionDeviceBody,
  deviceIdParams,
  listDevicesQuery,
};
