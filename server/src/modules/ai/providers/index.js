'use strict';

const { LocalAIProvider } = require('./LocalAIProvider');
const { CloudAIProvider } = require('./CloudAIProvider');
const env = require('../../../config/env');

function createAIProvider() {
  if (env.ai.provider === 'cloud') return new CloudAIProvider();
  return new LocalAIProvider();
}

module.exports = { createAIProvider };
