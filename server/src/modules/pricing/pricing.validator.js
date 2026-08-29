'use strict';

const Joi = require('joi');
const { schemas } = require('../../middleware/validateRequest');

const ruleBody = Joi.object({
  ruleName:        Joi.string().trim().min(2).max(150).required(),
  ruleType:        Joi.string().valid('peak_hour','off_peak','weekend','holiday','seasonal','branch_override','staff_override').required(),
  serviceId:       Joi.string().uuid().optional(),
  branchId:        Joi.string().uuid().optional(),
  adjustmentType:  Joi.string().valid('fixed','percentage','replace').required(),
  adjustmentValue: Joi.number().required(),
  minPrice:        Joi.number().min(0).precision(2).optional(),
  maxPrice:        Joi.number().min(0).precision(2).optional(),
  dayOfWeek:       Joi.string().trim().optional()
                     .description('Comma-separated days: monday,tuesday,saturday'),
  timeFrom:        Joi.string().pattern(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  timeTo:          Joi.string().pattern(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  validFrom:       Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
  validTo:         Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
  priority:        Joi.number().integer().min(0).max(100).default(0),
});

const listRulesQuery = Joi.object({
    serviceId:  Joi.string().uuid().optional(),
    branchId:   Joi.string().uuid().optional(),
    activeOnly: Joi.boolean().default(true),
    page:       Joi.number().integer().min(1).default(1),
    limit:      Joi.number().integer().min(1).max(100).default(20),
  });

const getRuleParams = Joi.object({ ruleId: schemas.uuidParam });

const createRuleBody = ruleBody;

const updateRuleParams = Joi.object({ ruleId: schemas.uuidParam });

const updateRuleBody = Joi.object({
    ruleName:        Joi.string().trim().min(2).max(150),
    adjustmentType:  Joi.string().valid('fixed','percentage','replace'),
    adjustmentValue: Joi.number(),
    minPrice:        Joi.number().min(0).precision(2).allow(null),
    maxPrice:        Joi.number().min(0).precision(2).allow(null),
    dayOfWeek:       Joi.string().trim().allow(null),
    timeFrom:        Joi.string().pattern(/^\d{2}:\d{2}(:\d{2})?$/).allow(null),
    timeTo:          Joi.string().pattern(/^\d{2}:\d{2}(:\d{2})?$/).allow(null),
    validFrom:       Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).allow(null),
    validTo:         Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).allow(null),
    priority:        Joi.number().integer().min(0).max(100),
    isActive:        Joi.boolean(),
  }).min(1);

const removeRuleParams = Joi.object({ ruleId: schemas.uuidParam });

const previewServiceQuery = Joi.object({
    serviceId: Joi.string().uuid().required(),
    branchId:  Joi.string().uuid().required(),
    date:      Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required(),
    time:      Joi.string().pattern(/^\d{2}:\d{2}(:\d{2})?$/).required(),
  });

module.exports = {
  listRulesQuery,
  getRuleParams,
  createRuleBody,
  updateRuleParams,
  updateRuleBody,
  removeRuleParams,
  previewServiceQuery,
};
