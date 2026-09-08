'use strict';

const { matchCatalogue, significantTokens } = require('../../src/modules/ai/tools/catalogueSearch');
const { fallbackUnderstand } = require('../../src/modules/ai/fallbackUnderstand');

describe('catalogue search tokens', () => {
  const rows = [
    { name: 'Classic Manicures', description: 'Hands', category_name: 'Nails' },
    { name: 'Deep Muscle Massage', description: 'Back and shoulders', category_name: 'Body' },
  ];

  test('a list-all sentence returns every service', () => {
    expect(significantTokens('List for me the services that you offer')).toEqual([]);
    expect(matchCatalogue(rows, 'List for me the services that you offer', ['name', 'description', 'category_name']))
      .toHaveLength(2);
  });

  test('listed leftover tokens still return every service', () => {
    expect(significantTokens('currently listed offerings')).toEqual([]);
  });

  test('a specific service name still filters', () => {
    const found = matchCatalogue(rows, 'massage', ['name', 'description', 'category_name']);
    expect(found.map((row) => row.name)).toEqual(['Deep Muscle Massage']);
  });

  test('picks a named service out of mixed Swahili English', () => {
    const { pickNamedRow } = require('../../src/modules/ai/tools/catalogueSearch');
    const found = pickNamedRow(rows, 'unaeza book deep muscle massage?', ['name']);
    expect(found.name).toBe('Deep Muscle Massage');
    expect(matchCatalogue(rows, 'unaeza book deep muscle massage?', ['name', 'description', 'category_name'])[0].name)
      .toBe('Deep Muscle Massage');
  });

  test('does not match a short syllable inside another service name', () => {
    const { pickNamedRow } = require('../../src/modules/ai/tools/catalogueSearch');
    expect(pickNamedRow(rows, 'can you help', ['name'])).toBeNull();
  });

  test('matches a unique prefix such as loc to Locs', () => {
    const { pickNamedRow } = require('../../src/modules/ai/tools/catalogueSearch');
    const salon = [
      { name: 'Braiding and Cornrows' },
      { name: 'Locs' },
    ];
    expect(pickNamedRow(salon, 'Loc', ['name']).name).toBe('Locs');
    expect(pickNamedRow(salon, 'Locs', ['name']).name).toBe('Locs');
  });
});

describe('fallback understand', () => {
  test('does not treat a list request as a service name', () => {
    const result = fallbackUnderstand('List for me the services that you offer');
    expect(result.requested_action).toBe('search_services');
    expect(result.intent).toBe('service_information');
    expect(result.entities.service).toBeNull();
  });

  test('treats unaeza book as a booking, not a new list', () => {
    const result = fallbackUnderstand('unaeza book deep muscle massage?');
    expect(result.intent).toBe('service_booking');
  });

  test('treats a service name after the menu as a booking, not another list', () => {
    expect(fallbackUnderstand('what service do you offer').intent).toBe('service_information');
    expect(fallbackUnderstand('what service do you offer').entities.service).toBeNull();

    const pick = fallbackUnderstand('Locs');
    expect(pick.intent).toBe('service_booking');
    expect(pick.entities.service.toLowerCase()).toBe('locs');

    const spoken = fallbackUnderstand('let do locs');
    expect(spoken.intent).toBe('service_booking');
    expect(spoken.entities.service.toLowerCase()).toContain('loc');
  });

  test('does not reset a phone number to the discovery prompt', () => {
    const result = fallbackUnderstand('0796161027');
    expect(result.entities.phone).toBe('+254796161027');
    expect(result.clarify).toBeNull();
  });
});

describe('sanitize list entities', () => {
  const { sanitizeUnderstanding } = require('../../src/modules/ai/fallbackUnderstand');

  test('drops a whole-sentence service entity from the local model', () => {
    const cleaned = sanitizeUnderstanding({
      intent: 'service_information',
      entities: { service: 'List for me the services that you offer' },
      requested_action: 'search_services',
    });
    expect(cleaned.entities.service).toBeNull();
  });
});

describe('list reply', () => {
  test('names live services from search_services', () => {
    const { formatFallbackReply } = require('../../src/modules/ai/orchestrator');
    const text = formatFallbackReply('Royal Beauty Hub', [{
      name: 'search_services',
      result: {
        data: [
          { name: 'Classic Manicures', base_price: 1500 },
          { name: 'Deep Muscle Massage', base_price: 4500 },
        ],
      },
    }], { intent: 'service_information' }, null, {});
    expect(text).toMatch(/Classic Manicures/);
    expect(text).toMatch(/Deep Muscle Massage/);
    expect(text).not.toMatch(/No public services/);
  });

  test('booking next question does not repeat the full menu', () => {
    const { formatFallbackReply } = require('../../src/modules/ai/orchestrator');
    const text = formatFallbackReply('Royal Beauty Hub', [{
      name: 'search_services',
      result: {
        data: [
          { name: 'Classic Manicures', base_price: 700 },
          { name: 'Deep Muscle Massage', base_price: 3000 },
        ],
      },
    }], { intent: 'service_booking' }, 'Which branch would you like for Deep Muscle Massage? Westlands, CBD.', {});
    expect(text).toMatch(/Which branch/);
    expect(text).not.toMatch(/^We offer:/);
  });
});
