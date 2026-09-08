'use strict';

const { AIProvider } = require('./AIProvider');
const aiConfig = require('../../../config/ai');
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

async function ollamaChat({ messages, json = false, maxTokens, model }) {
  const base = aiConfig.baseUrl;
  const timeoutMs = aiConfig.timeoutMs;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const chosen = model || aiConfig.models.informational;
  const body = {
    model: chosen,
    messages,
    stream: false,
    think: false,
    options: {
      temperature: json ? 0 : aiConfig.temperature,
      num_predict: maxTokens || aiConfig.maxOutputTokens,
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
    return {
      content: stripThink(data.message?.content || data.response || ''),
      usage: {
        inputTokens: Number(data.prompt_eval_count || 0),
        outputTokens: Number(data.eval_count || 0),
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

class LocalAIProvider extends AIProvider {
  async understand({ system, user, model }) {
    const result = await ollamaChat({
      json: true,
      maxTokens: 400,
      model: model || aiConfig.models.informational,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    });
    const parsed = extractJson(result.content);
    if (!parsed) {
      throw new Error('Local model did not return valid JSON');
    }
    parsed._usage = result.usage;
    return parsed;
  }

  async generateResponse({ system, user, model }) {
    return ollamaChat({
      model: model || aiConfig.models.informational,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    });
  }

  async health() {
    const model = aiConfig.models.informational;
    try {
      const res = await fetch(`${aiConfig.baseUrl}/api/tags`, { signal: AbortSignal.timeout(4000) });
      if (!res.ok) {
        return {
          ok: false,
          provider: 'ollama',
          model,
          reason: 'unreachable',
          detail: `Ollama returned HTTP ${res.status} at ${aiConfig.baseUrl}`,
        };
      }
      const data = await res.json();
      const names = (data.models || []).map((m) => m.name);
      const installed = names.some((n) => n === model || n.startsWith(`${model}:`));
      return {
        ok: true,
        provider: 'ollama',
        model,
        installed,
        reason: installed ? 'ok' : 'model_missing',
        detail: installed
          ? `Ollama is running with ${model}`
          : `Ollama is running, but ${model} is not installed. Run: ollama pull ${model}`,
      };
    } catch (err) {
      logger.info({ err: err.message, baseUrl: aiConfig.baseUrl }, 'Local AI health check failed');
      return {
        ok: false,
        provider: 'ollama',
        model,
        reason: 'unreachable',
        detail: `Nothing is listening at ${aiConfig.baseUrl}. Install Ollama, then run: ollama pull ${model}`,
      };
    }
  }
}

module.exports = { LocalAIProvider, extractJson };
