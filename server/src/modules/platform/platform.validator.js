'use strict';

const Joi = require('joi');
const { TENANT_STATUS } = require('../../config/constants');
const { phoneSchema } = require('../../utils/phone');


const updatePlatformSettings = Joi.object({
  settings: Joi.object().min(1).required(),
});

const createTenant = Joi.object({
  name:             Joi.string().trim().min(2).max(150).required(),
  slug:             Joi.string().lowercase().trim().pattern(/^[a-z0-9-]+$/).min(2).max(100).required(),
  subscriptionPlan: Joi.string().valid('starter', 'professional', 'enterprise').required(),
  defaultTimezone:  Joi.string().max(50).default('Africa/Nairobi'),
  primaryColor:     Joi.string().pattern(/^#[0-9A-Fa-f]{6}$/).optional(),
  secondaryColor:   Joi.string().pattern(/^#[0-9A-Fa-f]{6}$/).optional(),
  logoPath:         Joi.string().max(255).allow(null, ''),
});


const updateTenant = Joi.object({
  name:             Joi.string().trim().min(2).max(150),
  slug:             Joi.string().lowercase().trim().pattern(/^[a-z0-9-]+$/).min(2).max(100),
  subscriptionPlan: Joi.string().valid('starter', 'professional', 'enterprise'),
  defaultTimezone: Joi.string().max(50),
  primaryColor:     Joi.string().pattern(/^#[0-9A-Fa-f]{6}$/).allow(null, ''),
  secondaryColor:   Joi.string().pattern(/^#[0-9A-Fa-f]{6}$/).allow(null, ''),
  logoPath:         Joi.string().max(255).allow(null, ''),
  websiteOrigin:    Joi.string().trim().uri({ scheme: ['http', 'https'] }).allow('', null).max(255),
  owner: Joi.object({
    userId: Joi.string().uuid().required(),
    name: Joi.string().trim().min(2).max(150),
    email: Joi.string().email().lowercase().trim().max(150),
    phone: Joi.string().trim().max(20).allow('', null),
    status: Joi.string().valid('active', 'suspended', 'inactive'),
    password: Joi.string().min(12).max(128).allow('', null),
  }),
  branches: Joi.array().items(Joi.object({
    branchId: Joi.string().uuid().required(),
    name: Joi.string().trim().min(2).max(150),
    locationType: Joi.string().valid('main', 'branch', 'warehouse'),
    address: Joi.string().trim().max(255).allow('', null),
    town: Joi.string().trim().max(100).allow('', null),
    phone: Joi.string().trim().max(20).allow('', null),
    email: Joi.string().email().lowercase().trim().max(150).allow('', null),
    timezone: Joi.string().max(50),
    minAdvanceNoticeHours: Joi.number().integer().min(0).max(72),
    maxAdvanceBookingDays: Joi.number().integer().min(1).max(365),
    cancellationWindowHours: Joi.number().integer().min(0).max(168),
    isActive: Joi.boolean(),
  })),
  paymentAccounts: Joi.array().items(Joi.object({
    accountId: Joi.string().uuid().required(),
    provider: Joi.string().valid('mpesa', 'kcb', 'equity', 'im_bank', 'cash'),
    accountName: Joi.string().trim().min(2).max(150),
    isActive: Joi.boolean(),
    credentials: Joi.object().optional(),
  })),
}).min(1);

const tenantIdParam = Joi.object({
  tenantId: Joi.string().uuid().required(),
});

const updateTenantStatus = Joi.object({
  status: Joi.string().valid(...Object.values(TENANT_STATUS)).required(),
  reason: Joi.string().max(500).optional(),
});

const storeCollectionParams = Joi.object({
  collection: Joi.string().required(),
});


const listAuditLogsQuery = Joi.object({
  page:      Joi.number().integer().min(1).default(1),
  limit:     Joi.number().integer().min(1).max(100).default(25),
  search:    Joi.string().trim().max(150).allow('').default(''),
  action:    Joi.string().trim().max(100).allow('').default(''),
  actorRole: Joi.string().valid('system_admin', 'owner', 'manager', 'dispatch_officer', 'staff').allow('').default(''),
  tenantId:  Joi.string().uuid().allow('').default(''),
  status:    Joi.string().valid('success', 'failure').allow('').default(''),
  dateFrom:  Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).allow('').default(''),
  dateTo:    Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).allow('').default(''),
}).custom((value, helpers) => {
  if (value.dateFrom && value.dateTo && value.dateFrom > value.dateTo) {
    return helpers.error('any.invalid');
  }
  return value;
}, 'date range validation');

const storeCollectionQuery = Joi.object({
  tenantId: Joi.string().uuid().optional(),
  page:     Joi.number().integer().min(1).default(1),
  limit:    Joi.number().integer().min(1).max(100).default(20),
});

const listTenantsQuery = Joi.object({
  page:   Joi.number().integer().min(1).default(1),
  limit:  Joi.number().integer().min(1).max(100).default(20),
  status: Joi.string().valid(...Object.values(TENANT_STATUS)).allow('').default(''),
  search: Joi.string().trim().max(150).allow('').default(''),
});

const listApiClientActivityQuery = Joi.object({
  page:       Joi.number().integer().min(1).default(1),
  limit:      Joi.number().integer().min(1).max(100).default(25),
  search:     Joi.string().trim().max(150).allow('').default(''),
  clientId:   Joi.string().uuid().allow('').default(''),
  tenantId:   Joi.string().uuid().allow('').default(''),
  outcome:    Joi.string().valid('success', 'auth_failed', 'forbidden', 'not_found', 'client_error', 'error').allow('').default(''),
  statusCode: Joi.number().integer().min(100).max(599).optional(),
  dateFrom:   Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).allow('').default(''),
  dateTo:     Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).allow('').default(''),
});


const provisionTenant = Joi.object({
  tenant: Joi.object({
    name:             Joi.string().trim().min(2).max(150).required(),
    slug:             Joi.string().lowercase().trim().pattern(/^[a-z0-9-]+$/).min(2).max(100).required(),
    subscriptionPlan: Joi.string().valid('starter', 'professional', 'enterprise').required(),
    websiteOrigin:    Joi.string().trim().uri({ scheme: ['http', 'https'] }).allow('', null).max(255),
    status:           Joi.string().valid('trial', 'active').default('trial'),
    defaultTimezone:  Joi.string().max(50).default('Africa/Nairobi'),
    primaryColor:     Joi.string().pattern(/^#[0-9A-Fa-f]{6}$/).allow(null, ''),
    secondaryColor:   Joi.string().pattern(/^#[0-9A-Fa-f]{6}$/).allow(null, ''),
    logoPath:         Joi.string().max(255).allow(null, ''),
  }).required(),
  owner: Joi.object({
    enabled:   Joi.boolean().default(false),
    name:      Joi.when('enabled', { is: true, then: Joi.string().trim().min(2).max(150).required(), otherwise: Joi.forbidden() }),
    email:     Joi.when('enabled', { is: true, then: Joi.string().email().lowercase().trim().max(150).required(), otherwise: Joi.forbidden() }),
    phone:     Joi.when('enabled', { is: true, then: Joi.string().trim().max(20).allow('', null), otherwise: Joi.forbidden() }),
    password:  Joi.when('enabled', { is: true, then: Joi.string().min(12).max(128).required(), otherwise: Joi.forbidden() }),
  }).default({ enabled: false }),
  branch: Joi.object({
    enabled:                    Joi.boolean().default(false),
    name:                       Joi.when('enabled', { is: true, then: Joi.string().trim().min(2).max(150).required(), otherwise: Joi.forbidden() }),
    locationType:               Joi.when('enabled', { is: true, then: Joi.string().valid('main', 'branch', 'warehouse').default('branch'), otherwise: Joi.forbidden() }),
    address:                    Joi.when('enabled', { is: true, then: Joi.string().trim().max(255).allow('', null), otherwise: Joi.forbidden() }),
    town:                       Joi.when('enabled', { is: true, then: Joi.string().trim().max(100).allow('', null), otherwise: Joi.forbidden() }),
    phone:                      Joi.when('enabled', { is: true, then: Joi.string().trim().max(20).allow('', null), otherwise: Joi.forbidden() }),
    email:                      Joi.when('enabled', { is: true, then: Joi.string().email().lowercase().trim().max(150).allow('', null), otherwise: Joi.forbidden() }),
    timezone:                   Joi.when('enabled', { is: true, then: Joi.string().max(50).default('Africa/Nairobi'), otherwise: Joi.forbidden() }),
    minAdvanceNoticeHours:      Joi.when('enabled', { is: true, then: Joi.number().integer().min(0).max(72).default(2), otherwise: Joi.forbidden() }),
    maxAdvanceBookingDays:      Joi.when('enabled', { is: true, then: Joi.number().integer().min(1).max(365).default(90), otherwise: Joi.forbidden() }),
    cancellationWindowHours:    Joi.when('enabled', { is: true, then: Joi.number().integer().min(0).max(168).default(24), otherwise: Joi.forbidden() }),
  }).default({ enabled: false }),
  paymentAccount: Joi.object({
    enabled:      Joi.boolean().default(false),
    provider:     Joi.when('enabled', { is: true, then: Joi.string().valid('mpesa', 'kcb', 'equity', 'im_bank', 'cash').required(), otherwise: Joi.forbidden() }),
    accountName:  Joi.when('enabled', { is: true, then: Joi.string().trim().min(2).max(150).required(), otherwise: Joi.forbidden() }),
    credentials:  Joi.when('enabled', { is: true, then: Joi.object().required(), otherwise: Joi.forbidden() }),
  }).default({ enabled: false }),
});

const saveTenantEmailBody = Joi.object({
  host: Joi.string().trim().max(255).required(),
  port: Joi.number().integer().min(1).max(65535).default(587),
  secure: Joi.boolean().default(false),
  user: Joi.string().trim().max(150).required(),
  password: Joi.string().max(255).allow('', null).optional(),
  fromName: Joi.string().trim().max(100).required(),
  fromEmail: Joi.string().email().lowercase().trim().required(),
});

const saveTenantWhatsappBody = Joi.object({
  phoneNumberId: Joi.string().trim().min(5).max(40).required(),
  accessToken: Joi.string().trim().max(500).allow('', null).optional(),
  appSecret: Joi.string().trim().max(200).allow('', null).optional(),
  wabaId: Joi.string().trim().max(40).allow('', null).optional(),
  displayNumber: phoneSchema(Joi).allow('', null).optional(),
  enabled: Joi.boolean().default(true),
});

const platformNoticeBody = Joi.object({
  title: Joi.string().trim().min(2).max(200).required(),
  body: Joi.string().trim().min(1).max(4000).required(),
  link: Joi.string().trim().max(500).allow('', null).optional(),
  tenantId: Joi.string().uuid().optional(),
});

module.exports = {
  createTenant,
  updatePlatformSettings,
  provisionTenant,
  updateTenant,
  tenantIdParam,
  updateTenantStatus,
  storeCollectionParams,
  storeCollectionQuery,
  listTenantsQuery,
  listApiClientActivityQuery,
  listAuditLogsQuery,
  platformNoticeBody,
  saveTenantEmailBody,
  saveTenantWhatsappBody,
};
