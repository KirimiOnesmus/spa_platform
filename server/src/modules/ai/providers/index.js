'use strict';

const aiConfig = require('../../../config/ai');
const { LocalAIProvider } = require('./LocalAIProvider');
const { AnthropicProvider } = require('./AnthropicProvider');
const { OpenAICompatibleProvider } = require('./OpenAICompatibleProvider');

function createAIProvider(name = aiConfig.provider) {
  if (name === 'ollama' || name === 'local') return new LocalAIProvider();
  if (name === 'anthropic') return new AnthropicProvider();
  return new OpenAICompatibleProvider();
}

module.exports = { createAIProvider };
