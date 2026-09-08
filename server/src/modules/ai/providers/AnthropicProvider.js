'use strict';

const { AIProvider } = require('./AIProvider');
const aiConfig = require('../../../config/ai');
const { extractJson } = require('./OpenAICompatibleProvider');

function messagesUrl() {
  const base = aiConfig.baseUrl;
  if (base.endsWith('/v1/messages')) return base;
  return `${base}/v1/messages`;
}

async function anthropicMessages({ messages, json = false, maxTokens, model }) {
  if (!aiConfig.apiKey) {
    throw new Error('AI_API_KEY is not set');
  }
  const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n');
  const converted = messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content }));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), aiConfig.timeoutMs);
  const body = {
    model,
    max_tokens: maxTokens || aiConfig.maxOutputTokens,
    temperature: json ? 0 : aiConfig.temperature,
    system: json ? `${system}\nReturn a single JSON object only.` : system,
    messages: converted,
  };

  try {
    const res = await fetch(messagesUrl(), {
      method: 'POST',
      headers: {
        'x-api-key': aiConfig.apiKey,
        'anthropic-version': aiConfig.anthropicVersion,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error?.message || data.error || `Anthropic HTTP ${res.status}`);
    }
    const content = (data.content || [])
      .filter((block) => block.type === 'text')
      .map((block) => block.text)
      .join('\n');
    return {
      content: String(content).trim(),
      usage: {
        inputTokens: Number(data.usage?.input_tokens || 0),
        outputTokens: Number(data.usage?.output_tokens || 0),
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

class AnthropicProvider extends AIProvider {
  async understand({ system, user, model }) {
    const result = await anthropicMessages({
      json: true,
      maxTokens: 400,
      model: model || aiConfig.models.informational,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    });
    const parsed = extractJson(result.content);
    if (!parsed) throw new Error('Anthropic model did not return valid JSON');
    parsed._usage = result.usage;
    return parsed;
  }

  async generateResponse({ system, user, model }) {
    return anthropicMessages({
      model: model || aiConfig.models.informational,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    });
  }

  async health() {
    if (!aiConfig.apiKey) {
      return {
        ok: false,
        provider: 'anthropic',
        model: aiConfig.models.informational,
        reason: 'missing_key',
        detail: 'Set AI_API_KEY or ANTHROPIC_API_KEY.',
      };
    }
    return {
      ok: true,
      provider: 'anthropic',
      model: aiConfig.models.informational,
      installed: true,
      reason: 'ok',
      detail: `Using Anthropic at ${aiConfig.baseUrl}`,
    };
  }
}

module.exports = { AnthropicProvider };
