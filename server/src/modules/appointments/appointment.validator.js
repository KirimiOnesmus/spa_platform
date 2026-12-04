'use strict';

const Joi = require('joi');
const { schemas } = require('../../middleware/validateRequest');

const listAppointmentsQuery = Joi.object({
    branchId: Joi.string().uuid().optional(),
    staffId:  Joi.string().uuid().optional(),
    status:   Joi.string().valid('scheduled','confirmed','in_progress','completed','cancelled','no_show').optional(),
    date:     Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
    from:     Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to:       Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
    search:   Joi.string().trim().max(150).allow('').optional(),
    sort:     Joi.string().valid('upcoming').optional(),
    page:     Joi.number().integer().min(1).default(1),
    limit:    Joi.number().integer().min(1).max(200).default(50),
  });

const getAppointmentParams = Joi.object({ appointmentId: schemas.uuidParam });

const createAppointmentBody = Joi.object({
    branchId:       Joi.string().uuid().required(),
    serviceId:      Joi.string().uuid().required(),
    staffId:        Joi.string().uuid().optional(),
    scheduledDate:  Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required(),
    scheduledTime:  Joi.string().pattern(/^\d{2}:\d{2}(:\d{2})?$/).required(),
    customerPhone:  schemas.phone.required(),
    customerName:   Joi.string().trim().max(150).required(),
    customerEmail:  Joi.string().email().lowercase().trim().max(150).optional(),
    notes:          Joi.string().trim().max(2000).optional(),
    bookingSource:  Joi.string().valid('walk_in', 'phone', 'online').default('online'),
    holdId:         Joi.string().uuid().optional(),
  });

const updateAppointmentParams = Joi.object({ appointmentId: schemas.uuidParam });

const updateAppointmentBody = Joi.object({
    staffId:       Joi.string().uuid().allow(null),
    scheduledDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/),
    scheduledTime: Joi.string().pattern(/^\d{2}:\d{2}(:\d{2})?$/),
    notes:         Joi.string().trim().max(2000),
    internalNotes: Joi.string().trim().max(2000),
  }).min(1);

const updateAppointmentStatusParams = Joi.object({ appointmentId: schemas.uuidParam });

const updateAppointmentStatusBody = Joi.object({
    status: Joi.string().valid('confirmed','in_progress','completed','cancelled','no_show').required(),
    reason: Joi.string().trim().max(500).optional(),
    notes:  Joi.string().trim().max(2000).allow('', null).optional(),
  });

const staffAvailabilityQuery = Joi.object({
    branchId: Joi.string().uuid().required(),
    date:     Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
    time:     Joi.string().pattern(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
    durationMinutes: Joi.number().integer().min(5).max(480).optional(),
    serviceId: Joi.string().uuid().optional(),
    bookingSource: Joi.string().valid('walk_in', 'phone', 'online').optional(),
    excludeAppointmentId: Joi.string().uuid().optional(),
  });

module.exports = {
  listAppointmentsQuery,
  getAppointmentParams,
  createAppointmentBody,
  updateAppointmentParams,
  updateAppointmentBody,
  updateAppointmentStatusParams,
  updateAppointmentStatusBody,
  staffAvailabilityQuery,
};
