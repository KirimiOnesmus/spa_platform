'use strict';

const Joi = require('joi');
const { schemas } = require('../../middleware/validateRequest');

const listAppointmentsQuery = Joi.object({
    branchId: Joi.string().uuid().optional(),
    staffId:  Joi.string().uuid().optional(),
    status:   Joi.string().valid('scheduled','confirmed','in_progress','completed','cancelled','no_show').optional(),
    date:     Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
    page:     Joi.number().integer().min(1).default(1),
    limit:    Joi.number().integer().min(1).max(100).default(20),
  });

const getAppointmentParams = Joi.object({ appointmentId: schemas.uuidParam });

const createAppointmentBody = Joi.object({
    branchId:       Joi.string().uuid().required(),
    serviceId:      Joi.string().uuid().required(),
    staffId:        Joi.string().uuid().optional(),
    scheduledDate:  Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required(),
    scheduledTime:  Joi.string().pattern(/^\d{2}:\d{2}(:\d{2})?$/).required(),
    customerPhone:  Joi.string().trim().max(20).required(),
    customerName:   Joi.string().trim().max(150).required(),
    customerEmail:  Joi.string().email().lowercase().trim().max(150).optional(),
    notes:          Joi.string().trim().max(2000).optional(),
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
  });

module.exports = {
  listAppointmentsQuery,
  getAppointmentParams,
  createAppointmentBody,
  updateAppointmentParams,
  updateAppointmentBody,
  updateAppointmentStatusParams,
  updateAppointmentStatusBody,
};
