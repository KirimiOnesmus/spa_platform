'use strict';

const { AIProvider } = require('./AIProvider');
const env = require('../../../config/env');
const logger = require('../../../utils/logger');

function extractJson(text) {
  const raw = stripThink(text);
  const fenced = raw.match(/\{[\s\S]*\}/);
  if (!fenced) return null;
  try {
    return JSON.parse(fenced[0]);
  } catch {
    return null;
  }
}

function stripThink(text) {
  return String(text || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*$/gi, '')
    .trim();
}

async function ollamaChat({ messages, json = false, maxTokens }) {
  const base = env.ai.baseUrl;
  const timeoutMs = env.ai.timeoutMs;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const body = {
    model: env.ai.model,
    messages,
    stream: false,
    think: false,
    options: {
      temperature: json ? 0 : env.ai.temperature,
      num_predict: maxTokens || env.ai.maxTokens,
    },
  };
  if (json) body.format = 'json';

  try {
    const res = await fetch(`${base}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Ollama HTTP ${res.status}`);
    }
    return stripThink(data.message?.content || data.response || '');
  } finally {
    clearTimeout(timer);
  }
}

class LocalAIProvider extends AIProvider {
  async understand({ system, user }) {
    const content = await ollamaChat({
      json: true,
      maxTokens: 400,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    });
    const parsed = extractJson(content);
    if (!parsed) {
      throw new Error('Local model did not return valid JSON');
    }
    return parsed;
  }

  async generateResponse({ system, user }) {
    return ollamaChat({
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    });
  }

  async health() {
    try {
      const res = await fetch(`${env.ai.baseUrl}/api/tags`, { signal: AbortSignal.timeout(4000) });
      if (!res.ok) {
        return {
          ok: false,
          provider: 'local',
          model: env.ai.model,
          reason: 'unreachable',
          detail: `Ollama returned HTTP ${res.status} at ${env.ai.baseUrl}`,
        };
      }
      const data = await res.json();
      const names = (data.models || []).map((m) => m.name);
      const installed = names.some((n) => n === env.ai.model || n.startsWith(`${env.ai.model}:`));
      return {
        ok: true,
        provider: 'local',
        model: env.ai.model,
        installed,
        reason: installed ? 'ok' : 'model_missing',
        detail: installed
          ? `Ollama is running with ${env.ai.model}`
          : `Ollama is running, but ${env.ai.model} is not installed. Run: ollama pull ${env.ai.model}`,
      };
    } catch (err) {
      logger.info({ err: err.message, baseUrl: env.ai.baseUrl }, 'Local AI health check failed');
      return {
        ok: false,
        provider: 'local',
        model: env.ai.model,
        reason: 'unreachable',
        detail: `Nothing is listening at ${env.ai.baseUrl}. Install Ollama, then run: ollama pull ${env.ai.model}`,
      };
    }
  }
}

module.exports = { LocalAIProvider, extractJson };
