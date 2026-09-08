'use strict';

const { AIProvider } = require('./AIProvider');
const aiConfig = require('../../../config/ai');

function extractJson(text) {
  const raw = String(text || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fenced = raw.match(/\{[\s\S]*\}/);
  if (!fenced) return null;
  try {
    return JSON.parse(fenced[0]);
  } catch {
    return null;
  }
}

function chatUrl() {
  const base = aiConfig.baseUrl;
  if (base.endsWith('/chat/completions')) return base;
  return `${base}/chat/completions`;
}

async function chatCompletions({ messages, json = false, maxTokens, model }) {
  if (!aiConfig.apiKey) {
    throw new Error('AI_API_KEY is not set');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), aiConfig.timeoutMs);
  const body = {
    model,
    messages,
    stream: false,
    temperature: json ? 0 : aiConfig.temperature,
    max_tokens: maxTokens || aiConfig.maxOutputTokens,
  };
  if (json) body.response_format = { type: 'json_object' };

  try {
    const res = await fetch(chatUrl(), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${aiConfig.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error?.message || data.error || `AI HTTP ${res.status}`);
    }
    const content = data.choices?.[0]?.message?.content || '';
    return {
      content: String(content).trim(),
      usage: {
        inputTokens: Number(data.usage?.prompt_tokens || 0),
        outputTokens: Number(data.usage?.completion_tokens || 0),
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

class OpenAICompatibleProvider extends AIProvider {
  constructor() {
    super();
    this.name = aiConfig.provider;
  }

  async understand({ system, user, model }) {
    const result = await chatCompletions({
      json: true,
      maxTokens: 400,
      model: model || aiConfig.models.informational,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    });
    const parsed = extractJson(result.content);
    if (!parsed) throw new Error('Hosted model did not return valid JSON');
    parsed._usage = result.usage;
    return parsed;
  }

  async generateResponse({ system, user, model }) {
    const result = await chatCompletions({
      model: model || aiConfig.models.informational,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    });
    return result;
  }

  async health() {
    if (!aiConfig.apiKey) {
      return {
        ok: false,
        provider: this.name,
        model: aiConfig.models.informational,
        reason: 'missing_key',
        detail: 'Set AI_API_KEY (or OPENAI_API_KEY / ANTHROPIC_API_KEY) for this provider.',
      };
    }
    return {
      ok: true,
      provider: this.name,
      model: aiConfig.models.informational,
      installed: true,
      reason: 'ok',
      detail: `Using ${this.name} at ${aiConfig.baseUrl}`,
    };
  }
}

module.exports = { OpenAICompatibleProvider, extractJson };
