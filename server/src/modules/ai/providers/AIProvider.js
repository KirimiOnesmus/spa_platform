'use strict';

class AIProvider {
  async understand() {
    throw new Error('AIProvider.understand() must be implemented');
  }

  async generateResponse() {
    throw new Error('AIProvider.generateResponse() must be implemented');
  }

  async health() {
    return { ok: false, provider: 'none' };
  }
}

module.exports = { AIProvider };
