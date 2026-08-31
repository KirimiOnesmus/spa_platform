'use strict';

const { Router } = require('express');
const { asyncHandler } = require('../../middleware/asyncHandler');
const { clientAuthenticate } = require('../../middleware/clientAuthenticate');
const { success } = require('../../utils/response');

const router = Router();

router.use(clientAuthenticate);

router.get('/session', asyncHandler(async (req, res) => {
  return success(res, {
    clientId: req.apiClient.clientId,
    tenantId: req.apiClient.tenantId,
    name: req.apiClient.name,
    scopes: req.apiClient.scopes,
  });
}));

module.exports = router;
