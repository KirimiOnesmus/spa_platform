'use strict';

/**
 * Platform-wide AI settings. Swap vendor and model names here (or in .env)
 * without changing application code.
 *
 * AI_PROVIDER:
 *   openai | anthropic | deepseek | groq | ollama | openai_compatible
 *
 * OpenAI-compatible hosts (DeepSeek, Groq, Together, Azure-style gateways)
 * use AI_BASE_URL + AI_API_KEY + the model env vars.
 */

const PROVIDER_DEFAULTS = {
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    informational: 'gpt-4.1-mini',
    transactional: 'gpt-4.1-mini',
  },
  anthropic: {
    baseUrl: 'https://api.anthropic.com',
    informational: 'claude-haiku-4-5-20251001',
    transactional: 'claude-sonnet-4-5',
  },
  deepseek: {
    baseUrl: 'https://api.deepseek.com/v1',
    informational: 'deepseek-chat',
    transactional: 'deepseek-chat',
  },
  groq: {
    baseUrl: 'https://api.groq.com/openai/v1',
    informational: 'llama-3.3-70b-versatile',
    transactional: 'llama-3.3-70b-versatile',
  },
  ollama: {
    baseUrl: 'http://127.0.0.1:11434',
    informational: 'qwen3:8b',
    transactional: 'qwen3:8b',
  },
  openai_compatible: {
    baseUrl: 'http://127.0.0.1:11434/v1',
    informational: 'gpt-4o-mini',
    transactional: 'gpt-4o-mini',
  },
};

function num(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

const rawProvider = String(process.env.AI_PROVIDER || 'ollama').trim().toLowerCase();
const provider = rawProvider === 'local' ? 'ollama' : rawProvider;
const defaults = PROVIDER_DEFAULTS[provider] || PROVIDER_DEFAULTS.openai_compatible;

const monthlyCapUsd = num('AI_MONTHLY_COST_CAP_USD', 40);
const safetyBufferUsd = num('AI_COST_CAP_SAFETY_BUFFER_USD', 2);

const legacyModel = process.env.AI_MODEL || '';

module.exports = {
  enabled: process.env.AI_ENABLED !== 'false',
  provider,
  apiKey: process.env.AI_API_KEY || process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY || '',
  baseUrl: (process.env.AI_BASE_URL || defaults.baseUrl).replace(/\/$/, ''),
  models: {
    informational: process.env.AI_MODEL_INFORMATIONAL || legacyModel || defaults.informational,
    transactional: process.env.AI_MODEL_TRANSACTIONAL || legacyModel || defaults.transactional,
  },
  timeoutMs: num('AI_TIMEOUT_MS', 120000),
  maxOutputTokens: num('AI_MAX_OUTPUT_TOKENS', num('AI_MAX_TOKENS', 1024)),
  temperature: num('AI_TEMPERATURE', 0.2),
  toolMode: process.env.AI_TOOL_MODE || 'restricted',
  costCap: {
    monthlyCapUsd,
    safetyBufferUsd,
    enforcementCheckpointUsd: Math.max(0, monthlyCapUsd - safetyBufferUsd),
  },
  pricing: {
    inputUsdPerMillion: num('AI_INPUT_COST_PER_MILLION', 0.25),
    outputUsdPerMillion: num('AI_OUTPUT_COST_PER_MILLION', 1.25),
  },
  draftExpiryMinutes: num('AI_DRAFT_EXPIRY_MINUTES', 30),
  checkoutLinkExpiryMinutes: num('AI_CHECKOUT_LINK_EXPIRY_MINUTES', 30),
  anthropicVersion: process.env.ANTHROPIC_VERSION || '2023-06-01',
  isHosted(name = provider) {
    return name !== 'ollama';
  },
};
