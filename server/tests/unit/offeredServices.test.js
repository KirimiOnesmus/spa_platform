'use strict';

const {
  parseOfferedFromText,
  pickFromOffered,
  resolveHighlightedService,
  withOfferedServices,
} = require('../../src/modules/ai/offeredServices');

describe('offered services from the conversation', () => {
  const offered = [
    { service_id: 's1', name: 'Braiding and Cornrows' },
    { service_id: 's2', name: 'Locs' },
  ];

  test('parses names out of the We offer menu', () => {
    expect(parseOfferedFromText(
      'We offer: Braiding and Cornrows (KES 2,500); Locs (KES 4,000). I can look up live services.',
    )).toEqual(['Braiding and Cornrows', 'Locs']);
  });

  test('matches the named or highlighted service from that menu', () => {
    expect(pickFromOffered('Locs', offered).service_id).toBe('s2');
    expect(pickFromOffered('let do locs', offered).service_id).toBe('s2');
    expect(pickFromOffered('the first one', offered).service_id).toBe('s1');
    expect(pickFromOffered('the second', offered).service_id).toBe('s2');
  });

  test('uses a customer mention from earlier turns', () => {
    const history = [
      { sender_type: 'system', body: 'We offer: Braiding and Cornrows (KES 2,500); Locs (KES 4,000).' },
      { sender_type: 'customer', body: 'Locs' },
      { sender_type: 'system', body: 'We offer: Braiding and Cornrows (KES 2,500); Locs (KES 4,000).' },
    ];
    const picked = resolveHighlightedService({
      userMessage: 'ok book that',
      understanding: { entities: {} },
      context: { offeredServices: offered },
      history,
    });
    expect(picked.name).toBe('Locs');
  });

  test('does not keep Locs when the customer greets or names another service', () => {
    const history = [
      { sender_type: 'system', body: 'We offer: Braiding and Cornrows (KES 2,500); Locs (KES 4,000).' },
      { sender_type: 'customer', body: 'Locs' },
      { sender_type: 'system', body: 'No stylist at this branch is assigned to Locs yet.' },
    ];
    expect(resolveHighlightedService({
      userMessage: 'Hello',
      understanding: { entities: {} },
      context: { offeredServices: offered },
      history,
    })).toBeNull();
    expect(resolveHighlightedService({
      userMessage: 'Hair service',
      understanding: { entities: { service: 'Hair service' } },
      context: { offeredServices: offered },
      history,
    })).toBeNull();
  });

  test('stores live search hits on the booking context', () => {
    const next = withOfferedServices({ serviceId: null }, [{
      name: 'search_services',
      result: { data: offered },
    }]);
    expect(next.offeredServices.map((row) => row.name)).toEqual(['Braiding and Cornrows', 'Locs']);
  });
});
