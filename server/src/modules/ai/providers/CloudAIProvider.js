'use strict';

const { AIProvider } = require('./AIProvider');

class CloudAIProvider extends AIProvider {
  async understand() {
    throw new Error('Cloud AI is not enabled. Use AI_PROVIDER=local.');
  }

  async generateResponse() {
    throw new Error('Cloud AI is not enabled. Use AI_PROVIDER=local.');
  }

  async health() {
    return { ok: false, provider: 'cloud', enabled: false };
  }
}

module.exports = { CloudAIProvider };
