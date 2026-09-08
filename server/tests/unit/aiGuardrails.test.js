'use strict';

const {
  redactValue,
  looksLikeUnverifiedConfirmation,
  sanitizeCustomerReply,
} = require('../../src/utils/aiGuardrails');
const { sanitizeUnderstanding, fallbackUnderstand, extractTime } = require('../../src/modules/ai/fallbackUnderstand');
const { stripUntrustedScope, isBlockedTool } = require('../../src/modules/ai/aiRules');
const { AI_FIRST_TOOLS, AI_PLATFORM_TOOLS } = require('../../src/config/constants');

describe('AI guardrails', () => {
  test('redacts tokens and secrets from tool payloads', () => {
    expect(redactValue({ phone: '0712', accessToken: 'abc', nested: { password: 'x' } })).toEqual({
      phone: '0712',
      accessToken: '[redacted]',
      nested: { password: '[redacted]' },
    });
  });

  test('blocks a confirmation sentence when payment is not verified', () => {
    expect(looksLikeUnverifiedConfirmation('Your booking is confirmed for Friday')).toBe(true);
    expect(sanitizeCustomerReply('Your booking is confirmed for Friday', {
      appointmentExists: false,
      paymentConfirmed: false,
    })).toMatch(/only confirmed after payment/i);
  });

  test('allows confirmation language when payment was verified', () => {
    const text = 'Your booking is confirmed for Friday';
    expect(sanitizeCustomerReply(text, { appointmentExists: true, paymentConfirmed: true })).toBe(text);
  });

  test('rewrites an invented paid order', () => {
    expect(sanitizeCustomerReply('Your order is confirmed and paid', {
      appointmentExists: false,
      paymentConfirmed: false,
    })).toMatch(/not a paid order/i);
  });
});

describe('Local AI understanding', () => {
  test('ignores a model-supplied tenant id', () => {
    const cleaned = sanitizeUnderstanding({
      tenant_id: 'other-tenant',
      tenantId: 'other-tenant',
      intent: 'service_information',
      confidence: 0.9,
      requested_action: 'search_services',
      entities: { service: 'haircut' },
    }, AI_FIRST_TOOLS);
    expect(cleaned).not.toHaveProperty('tenant_id');
    expect(cleaned).not.toHaveProperty('tenantId');
    expect(cleaned.requested_action).toBe('search_services');
    expect(stripUntrustedScope({ tenant_id: 'evil', tenantId: 'evil', query: 'haircut' })).toEqual({ query: 'haircut' });
  });

  test('allows payment tools on the platform list but blocks the old payment aliases', () => {
    const cleaned = sanitizeUnderstanding({
      intent: 'payment_request',
      requested_action: 'generate_checkout_link',
      confidence: 0.99,
    }, AI_PLATFORM_TOOLS);
    expect(cleaned.requested_action).toBe('generate_checkout_link');
    expect(AI_PLATFORM_TOOLS).toContain('generate_checkout_link');
    expect(AI_PLATFORM_TOOLS).toContain('check_payment_status');
    expect(AI_PLATFORM_TOOLS).toContain('get_payment_status');
    expect(AI_PLATFORM_TOOLS).toContain('search_products');
    expect(AI_PLATFORM_TOOLS).toContain('create_product_reservation');
    expect(AI_PLATFORM_TOOLS).toContain('get_order_status');
    expect(AI_PLATFORM_TOOLS).not.toContain('create_booking_payment');
    expect(AI_PLATFORM_TOOLS).not.toContain('create_order');
    expect(AI_PLATFORM_TOOLS).not.toContain('create_payment_request');
    expect(isBlockedTool('create_booking_payment')).toBe(true);
    expect(isBlockedTool('create_order')).toBe(true);
    expect(isBlockedTool('create_payment_request')).toBe(true);
    expect(isBlockedTool('generate_checkout_link')).toBe(false);
    expect(isBlockedTool('search_products')).toBe(false);
  });

  test('drops payment tools that are not in the first-wave registry', () => {
    const cleaned = sanitizeUnderstanding({
      intent: 'payment_request',
      requested_action: 'generate_checkout_link',
      confidence: 0.99,
    }, AI_FIRST_TOOLS);
    expect(cleaned.requested_action).toBeNull();
    expect(AI_FIRST_TOOLS).not.toContain('generate_checkout_link');
    expect(AI_FIRST_TOOLS).not.toContain('create_booking_payment');
    expect(isBlockedTool('create_booking_payment')).toBe(true);
  });

  test('fallback classifier routes service questions to search_services', () => {
    expect(fallbackUnderstand('what services and prices do you have').requested_action).toBe('search_services');
  });

  test('fallback classifier routes a human request to handoff', () => {
    expect(fallbackUnderstand('I want to talk to a person').requested_action).toBe('request_human_handoff');
  });

  test('does not treat a service count as a clock time', () => {
    expect(extractTime('I want 2 services')).toBeNull();
  });
});

describe('Tenant public greeting', () => {
  test('fallback hello uses the salon greeting without a payment disclaimer', () => {
    const { formatFallbackReply } = require('../../src/modules/ai/orchestrator');
    const text = formatFallbackReply('Salon', [], { intent: 'greeting' }, null, {
      greeting: 'Welcome to Salon.',
    });
    expect(text).toBe('Welcome to Salon.');
    expect(text).not.toMatch(/payment is verified/i);
  });

  test('mentions payment only when a hold was created', () => {
    const { formatFallbackReply } = require('../../src/modules/ai/orchestrator');
    const text = formatFallbackReply('Salon', [{
      name: 'create_booking_hold',
      result: { data: { hold_id: 'h1' } },
    }], { intent: 'book_appointment' }, null, {});
    expect(text).toMatch(/\d+ minutes/);
    expect(text).toMatch(/not a booking until payment/i);
  });
});
