'use strict';

const service = require('./platform-provider-payment.service');
const response = require('../../utils/response');
const { auditLog } = require('../../middleware/auditLogger');

async function listProviderConfigs(req, res) {
  return response.success(res, await service.listProviderConfigs());
}

async function getProviderConfig(req, res) {
  const config = await service.getProviderConfig(req.params.providerConfigId);
  if (!config) return response.notFound(res, 'Payment provider configuration not found');
  return response.success(res, config);
}

async function saveProviderConfig(req, res) {
  const result = await service.saveProviderConfig({
    ...req.body,
    createdBy: req.user.userId,
    updatedBy: req.user.userId,
  });
  if (!result.success) {
    if (result.reason === 'CREDENTIALS_REQUIRED') return response.badRequest(res, 'Provider credentials are required before activating a new configuration');
    return response.badRequest(res, 'Invalid payment provider configuration');
  }

  auditLog({
    req,
    action: 'payment.provider_configured',
    targetType: 'payment_provider_config',
    targetId: result.config.providerConfigId,
    changes: {
      provider: req.body.provider,
      environment: req.body.environment,
      status: req.body.status,
      credentials: req.body.credentials ? '[REDACTED]' : undefined,
      webhookSecret: req.body.webhookSecret ? '[REDACTED]' : undefined,
    },
  });
  return response.success(res, result.config);
}

async function testProvider(req, res) {
  const result = await service.testProvider(req.params.providerConfigId);
  if (!result.success && result.reason === 'NOT_FOUND') return response.notFound(res, 'Payment provider configuration not found');
  if (!result.success && result.reason === 'INVALID_CREDENTIALS') return response.badRequest(res, result.message);
  if (!result.success && result.reason === 'CREDENTIALS_UNREADABLE') return response.badRequest(res, 'Stored provider credentials could not be decrypted');
  if (!result.success && result.reason === 'INVALID_PROVIDER') return response.badRequest(res, 'Unsupported payment provider');
  if (!result.success && result.reason === 'TEST_FAILED') return response.success(res, { ok: false, ...result.result, config: result.config });
  return response.success(res, { ok: true, ...result.result, config: result.config });
}

module.exports = { listProviderConfigs, getProviderConfig, saveProviderConfig, testProvider };
