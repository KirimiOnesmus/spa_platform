'use strict';

const { Router } = require('express');
const controller = require('./platform.controller');
const { asyncHandler } = require('../../middleware/asyncHandler');
const validator   = require('./platform.validator');
const { authenticate }    = require('../../middleware/authenticate');
const { systemAdminOnly } = require('../../middleware/authorize');
const { validate }        = require('../../middleware/validateRequest');
const { adminLimiter }    = require('../../middleware/rateLimiter');
const paymentController = require('./platform-payment.controller');
const paymentValidator = require('./platform-payment.validator');
const providerPaymentController = require('./platform-provider-payment.controller');
const providerPaymentValidator = require('./platform-provider-payment.validator');
const userValidator = require('./platform-user.validator');
const apiClientValidator = require('./platform-api-client.validator');

const router = Router();

router.use(authenticate, systemAdminOnly, adminLimiter);

router.get('/settings', asyncHandler(controller.getPlatformSettings));
router.patch(
  '/settings',
  validate({ body: validator.updatePlatformSettings }),
  asyncHandler(controller.updatePlatformSettings),
);

router.get(
  '/audit-logs',
  validate({ query: validator.listAuditLogsQuery }),
  asyncHandler(controller.listAuditLogs),
);

router.get(
  '/users',
  validate({ query: userValidator.listUsersQuery }),
  asyncHandler(controller.listSystemUsers),
);

router.get(
  '/users/options',
  asyncHandler(controller.listUserOptions),
);

router.get(
  '/users/:userId',
  validate({ params: userValidator.userIdParam }),
  asyncHandler(controller.getSystemUser),
);

router.post(
  '/users',
  validate({ body: userValidator.createUserBody }),
  asyncHandler(controller.createSystemUser),
);

router.patch(
  '/users/:userId',
  validate({ params: userValidator.userIdParam, body: userValidator.updateUserBody }),
  asyncHandler(controller.updateSystemUser),
);

router.post(
  '/users/:userId/reset-password',
  validate({ params: userValidator.userIdParam, body: userValidator.resetPasswordBody }),
  asyncHandler(controller.resetSystemUserPassword),
);

router.get(
  '/tenants',
  validate({ query: validator.listTenantsQuery }),
  asyncHandler(controller.listTenants),
);

router.get('/api-scopes', asyncHandler(controller.listApiScopes));
router.get(
  '/api-clients/activity',
  validate({ query: validator.listApiClientActivityQuery }),
  asyncHandler(controller.listApiClientActivity),
);
router.get('/api-clients', asyncHandler(controller.listApiClients));
router.get('/api-clients/:clientId', asyncHandler(controller.getApiClient));
router.post('/api-clients', validate({ body: apiClientValidator.createApiClient }), asyncHandler(controller.createApiClient));
router.patch('/api-clients/:clientId', validate({ body: apiClientValidator.updateApiClient }), asyncHandler(controller.updateApiClient));
router.post('/api-clients/:clientId/revoke', asyncHandler(controller.revokeApiClient));

router.get(
  '/payments/providers',
  asyncHandler(providerPaymentController.listProviderConfigs),
);

router.get(
  '/payments/providers/:providerConfigId',
  validate({ params: providerPaymentValidator.providerConfigIdParam }),
  asyncHandler(providerPaymentController.getProviderConfig),
);

router.post(
  '/payments/providers',
  validate({ body: providerPaymentValidator.upsertProviderConfigBody }),
  asyncHandler(providerPaymentController.saveProviderConfig),
);

router.post(
  '/payments/providers/:providerConfigId/test',
  validate({ params: providerPaymentValidator.providerConfigIdParam }),
  asyncHandler(providerPaymentController.testProvider),
);

router.get(
  '/payments/accounts',
  validate({ query: paymentValidator.listAccountsQuery }),
  asyncHandler(paymentController.listAccounts),
);

router.get(
  '/payments/accounts/:accountId',
  validate({ params: paymentValidator.accountIdParam }),
  asyncHandler(paymentController.getAccount),
);

router.post(
  '/payments/accounts',
  validate({ body: paymentValidator.createAccountBody }),
  asyncHandler(paymentController.createAccount),
);

router.patch(
  '/payments/accounts/:accountId',
  validate({ params: paymentValidator.accountIdParam, body: paymentValidator.updateAccountBody }),
  asyncHandler(paymentController.updateAccount),
);

router.post(
  '/tenants',
  validate({ body: validator.createTenant }),
  asyncHandler(controller.createTenant),
);

router.post(
  '/tenants/provision',
  validate({ body: validator.provisionTenant }),
  asyncHandler(controller.provisionTenantPackage),
);

router.get(
  '/tenants/:tenantId',
  validate({ params: validator.tenantIdParam }),
  asyncHandler(controller.getTenant),
);

router.patch(
  '/tenants/:tenantId',
  validate({ params: validator.tenantIdParam, body: validator.updateTenant }),
  asyncHandler(controller.updateTenant),
);

router.patch(
  '/tenants/:tenantId/status',
  validate({ params: validator.tenantIdParam, body: validator.updateTenantStatus }),
  asyncHandler(controller.updateTenantStatus),
);

router.get(
  '/tenants/:tenantId/communications',
  validate({ params: validator.tenantIdParam }),
  asyncHandler(controller.getTenantCommunications),
);

router.put(
  '/tenants/:tenantId/communications/email',
  validate({ params: validator.tenantIdParam, body: validator.saveTenantEmailBody }),
  asyncHandler(controller.saveTenantEmail),
);

router.put(
  '/tenants/:tenantId/communications/whatsapp',
  validate({ params: validator.tenantIdParam, body: validator.saveTenantWhatsappBody }),
  asyncHandler(controller.saveTenantWhatsapp),
);

router.get(
  '/store/health',
  asyncHandler(controller.getStoreHealth),
);

router.get(
  '/store/:collection',
  validate({ params: validator.storeCollectionParams, query: validator.storeCollectionQuery }),
  asyncHandler(controller.getStoreCollection),
);

router.get(
  '/health/detailed',
  asyncHandler(controller.getDetailedHealth),
);

router.get(
  '/notices',
  asyncHandler(controller.listPlatformNotices),
);

router.post(
  '/notices',
  validate({ body: validator.platformNoticeBody }),
  asyncHandler(controller.postPlatformNotice),
);

module.exports = router;
