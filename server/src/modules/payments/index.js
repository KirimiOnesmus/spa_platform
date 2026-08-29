'use strict';

const providerService = require('./payment-provider.service');
const webhookRoutes = require('./webhook.routes');

module.exports = { providerService, webhookRoutes };
