'use strict';

const { AI_WORKFLOW_STATE } = require('../../src/config/constants');
const { extractTime, extractDate, coerceClockTime, sanitizeUnderstanding, customerConfirmsHold, wantsReplaceHold, asksForOpenTimes } = require('../../src/modules/ai/fallbackUnderstand');
const { mergeContext, advanceBooking, emptyContext } = require('../../src/modules/ai/bookingFlow');

function mockRun(handlers) {
  const calls = [];
  async function run(name, args) {
    calls.push({ name, args });
    const handler = handlers[name];
    if (!handler) return { error: `missing ${name}`, status: 'error' };
    return handler(args);
  }
  return { run, calls };
}

describe('Booking AI clock times', () => {
  test('accepts 3pm and 15:00, not a bare number in a sentence', () => {
    expect(extractTime('Around 3pm')).toBe('15:00:00');
    expect(extractTime('15:00')).toBe('15:00:00');
    expect(extractTime('I want 2 services')).toBeNull();
    expect(extractTime('What time is free on that day?')).toBeNull();
    expect(asksForOpenTimes('What time is free on that day?')).toBe(true);
    expect(asksForOpenTimes('Friday 3pm')).toBe(false);
    expect(coerceClockTime('afternoon')).toBeNull();
  });

  test('does not treat afternoon as a bookable time from the model', () => {
    const cleaned = sanitizeUnderstanding({
      intent: 'service_booking',
      entities: { time_preference: 'afternoon', service: 'haircut' },
    });
    expect(cleaned.entities.time).toBeNull();
    expect(cleaned.entities.service).toBe('haircut');
  });

  test('parses Friday this week and around 3pm from Nairobi weekdays', () => {
    const wednesday = new Date('2026-09-02T10:00:00+03:00');
    expect(extractDate('on friday this week at around 3pm', wednesday)).toBe('2026-09-04');
    expect(extractDate('jumaa wiki hii', wednesday)).toBe('2026-09-04');
    expect(extractDate('next week Friday', wednesday)).toBe('2026-09-11');
    expect(extractTime('on friday this week at around 3pm')).toBe('15:00:00');
  });

  test('keeps the conversation date for 4pm the same day and similar phrases', () => {
    const friday = '2026-09-04';
    const wednesday = new Date('2026-09-02T10:00:00+03:00');
    expect(extractTime('4pm the same day')).toBe('16:00:00');
    expect(extractTime("4 o'clock")).toBe('16:00:00');
    expect(extractTime('4 in the afternoon')).toBe('16:00:00');
    expect(extractDate('4pm the same day', wednesday, friday)).toBe(friday);
    expect(extractDate('hiyo siku', wednesday, friday)).toBe(friday);
    const previous = {
      ...emptyContext(),
      serviceId: 's2',
      serviceName: 'Deep Muscle Massage',
      branchId: 'b1',
      branchName: 'KTDA House',
      date: friday,
      time: '15:00:00',
    };
    const merged = mergeContext(previous, { intent: 'service_booking', entities: {} }, '4pm the same day');
    expect(merged.date).toBe(friday);
    expect(merged.time).toBe('16:00:00');
  });

  test('reads change date to the 5th as a new calendar day', () => {
    const wednesday = new Date('2026-09-02T10:00:00+03:00');
    expect(extractDate('change date to 5th', wednesday)).toBe('2026-09-05');
    expect(extractDate('change the date from 4th to 5th', wednesday)).toBe('2026-09-05');
    expect(extractDate('I want 2 services', wednesday)).toBeNull();
    const previous = {
      ...emptyContext(),
      serviceId: 's2',
      serviceName: 'Deep Muscle Massage',
      branchId: 'b1',
      branchName: 'KTDA House',
      date: '2026-09-04',
      time: '10:00:00',
      awaitingHoldConfirm: true,
      staffId: 'u1',
      staffName: 'Jane',
    };
    const merged = mergeContext(previous, { intent: 'booking_change', entities: {} }, 'change the date from 4th to 15th');
    expect(merged.date).toBe('2026-09-15');
    expect(merged.time).toBe('10:00:00');
    expect(merged.awaitingHoldConfirm).toBe(false);
    expect(merged.staffId).toBeNull();
  });
});

describe('Booking AI conversation steps', () => {
  const ctx = {
    tenantId: 't1',
    tenantCustomerId: 'c1',
    displayName: 'Ada',
    channel: 'whatsapp',
    channelIdentifier: '+254712000000',
  };

  test('asks for a branch after matching a service and date', async () => {
    const { run, calls } = mockRun({
      search_services: () => ({ data: [{ service_id: 's1', name: 'Haircut' }], status: 'ok' }),
      get_branch_information: () => ({
        data: [{ branch_id: 'b1', name: 'Westlands' }, { branch_id: 'b2', name: 'CBD' }],
        status: 'ok',
      }),
    });
    const understanding = {
      intent: 'service_booking',
      entities: { service: 'haircut', date: extractDate('tomorrow') },
    };
    const merged = mergeContext(emptyContext(), understanding, 'I want to book a haircut tomorrow');
    const stepped = await advanceBooking({
      ctx,
      context: merged,
      understanding,
      userMessage: 'I want to book a haircut tomorrow',
      run,
    });
    expect(stepped.workflowState).toBe(AI_WORKFLOW_STATE.SERVICE_SELECTED);
    expect(stepped.context.serviceId).toBe('s1');
    expect(stepped.context.date).toBeTruthy();
    expect(stepped.clarify).toMatch(/which branch/i);
    expect(calls.map((c) => c.name)).toEqual(['search_services', 'get_branch_information']);
    expect(calls.some((c) => c.name === 'create_booking_hold')).toBe(false);
  });

  test('matches a service named inside mixed Swahili English', async () => {
    const { run } = mockRun({
      search_services: () => ({
        data: [
          { service_id: 's1', name: 'Classic Manicures' },
          { service_id: 's2', name: 'Deep Muscle Massage' },
        ],
        status: 'ok',
      }),
      get_branch_information: () => ({
        data: [{ branch_id: 'b1', name: 'Westlands' }, { branch_id: 'b2', name: 'CBD' }],
        status: 'ok',
      }),
    });
    const understanding = { intent: 'service_booking', entities: {} };
    const merged = mergeContext(emptyContext(), understanding, 'unaeza book deep muscle massage?');
    const stepped = await advanceBooking({
      ctx,
      context: merged,
      understanding,
      userMessage: 'unaeza book deep muscle massage?',
      run,
    });
    expect(stepped.context.serviceId).toBe('s2');
    expect(stepped.context.serviceName).toBe('Deep Muscle Massage');
    expect(stepped.clarify).toMatch(/which branch/i);
    expect(stepped.clarify).not.toMatch(/which service/i);
  });

  test('a one-word service pick continues to the branch question', async () => {
    const { run, calls } = mockRun({
      search_services: (args) => {
        const all = [
          { service_id: 's1', name: 'Braiding and Cornrows' },
          { service_id: 's2', name: 'Locs' },
        ];
        if (!args?.query) return { data: all, status: 'ok' };
        const q = String(args.query).toLowerCase();
        return { data: all.filter((row) => row.name.toLowerCase().includes(q.slice(0, 3))), status: 'ok' };
      },
      get_branch_information: () => ({
        data: [{ branch_id: 'b1', name: 'KTDA House' }],
        status: 'ok',
      }),
    });
    const understanding = { intent: 'service_booking', entities: { service: 'Locs' } };
    const merged = mergeContext(emptyContext(), understanding, 'Locs');
    const stepped = await advanceBooking({
      ctx,
      context: merged,
      understanding,
      userMessage: 'Locs',
      run,
    });
    expect(stepped.context.serviceId).toBe('s2');
    expect(stepped.context.serviceName).toBe('Locs');
    expect(stepped.clarify).toMatch(/which branch|what day/i);
    expect(stepped.clarify).not.toMatch(/we offer/i);
    expect(calls.filter((c) => c.name === 'search_services').length).toBe(1);
  });

  test('reuses the service highlighted in the last menu instead of listing again', async () => {
    const { run, calls } = mockRun({
      get_branch_information: () => ({
        data: [{ branch_id: 'b1', name: 'KTDA House' }, { branch_id: 'b2', name: 'Westlands' }],
        status: 'ok',
      }),
    });
    const previous = {
      ...emptyContext(),
      offeredServices: [
        { service_id: 's1', name: 'Braiding and Cornrows' },
        { service_id: 's2', name: 'Locs' },
      ],
    };
    const understanding = { intent: 'unknown', entities: {} };
    const merged = mergeContext(previous, understanding, 'the second one');
    const stepped = await advanceBooking({
      ctx,
      context: merged,
      understanding,
      userMessage: 'the second one',
      run,
      history: [
        { sender_type: 'system', body: 'We offer: Braiding and Cornrows (KES 2,500); Locs (KES 4,000).' },
        { sender_type: 'customer', body: 'the second one' },
      ],
    });
    expect(stepped.context.serviceId).toBe('s2');
    expect(stepped.context.serviceName).toBe('Locs');
    expect(stepped.clarify).toMatch(/which branch/i);
    expect(calls.map((c) => c.name)).toEqual(['get_branch_information']);
  });

  test('asks for a clock time after the branch is chosen', async () => {
    const { run, calls } = mockRun({
      get_branch_information: () => ({
        data: [{ branch_id: 'b1', name: 'Westlands' }, { branch_id: 'b2', name: 'CBD' }],
        status: 'ok',
      }),
      check_service_availability: () => ({
        data: {
          available: true,
          suggestions: ['09:00', '10:00', '14:00'],
          duration_minutes: 60,
          total_qualified: 2,
        },
        status: 'ok',
      }),
    });
    const previous = {
      ...emptyContext(),
      serviceId: 's1',
      serviceName: 'Haircut',
      date: '2026-09-03',
    };
    const understanding = { intent: 'service_booking', entities: { branch: 'Westlands' } };
    const merged = mergeContext(previous, understanding, 'Westlands');
    const stepped = await advanceBooking({
      ctx,
      context: merged,
      understanding,
      userMessage: 'Westlands',
      run,
    });
    expect(stepped.workflowState).toBe(AI_WORKFLOW_STATE.BRANCH_SELECTED);
    expect(stepped.context.branchId).toBe('b1');
    expect(stepped.clarify).toMatch(/09:00/);
    expect(stepped.clarify).toMatch(/which time works/i);
    expect(calls.some((c) => c.name === 'check_service_availability')).toBe(true);
    expect(calls.find((c) => c.name === 'check_service_availability').args.time).toBeUndefined();
  });

  test('checks availability then asks to reserve, and only holds after yes', async () => {
    const { run, calls } = mockRun({
      check_service_availability: () => ({
        data: { available: true, staff: [{ staff_id: 'u1', name: 'Jane' }] },
        status: 'ok',
      }),
      create_booking_hold: () => ({ data: { hold_id: 'h1' }, status: 'ok' }),
      check_payment_status: () => ({ data: { confirmed: false, appointment_id: null }, status: 'ok' }),
      calculate_deposit: () => ({ data: { amount: 500, purpose: 'deposit' }, status: 'ok' }),
    });
    const ready = {
      ...emptyContext(),
      serviceId: 's1',
      serviceName: 'Haircut',
      branchId: 'b1',
      branchName: 'Westlands',
      date: '2026-09-03',
    };
    const atThree = mergeContext(ready, { intent: 'service_booking', entities: { time: '3pm' } }, 'Around 3pm');
    const offer = await advanceBooking({
      ctx,
      context: atThree,
      understanding: { intent: 'service_booking', entities: { time: '3pm' } },
      userMessage: 'Around 3pm',
      run,
    });
    expect(offer.workflowState).toBe(AI_WORKFLOW_STATE.TIME_SELECTED);
    expect(offer.context.awaitingHoldConfirm).toBe(true);
    expect(offer.clarify).toMatch(/reserve/i);
    expect(calls.some((c) => c.name === 'create_booking_hold')).toBe(false);

    const confirmed = await advanceBooking({
      ctx,
      context: offer.context,
      understanding: { intent: 'service_booking', entities: {} },
      userMessage: 'Yes',
      run,
    });
    expect(confirmed.workflowState).toBe(AI_WORKFLOW_STATE.HOLD_CREATED);
    expect(confirmed.context.holdId).toBe('h1');
    expect(calls.some((c) => c.name === 'create_booking_hold')).toBe(true);
  });

  test('parses friday this week at 3pm instead of asking for the day again', async () => {
    const { run, calls } = mockRun({
      check_service_availability: () => ({
        data: { available: true, staff: [{ staff_id: 'u1', name: 'Jane' }] },
        status: 'ok',
      }),
    });
    const previous = {
      ...emptyContext(),
      serviceId: 's2',
      serviceName: 'Deep Muscle Massage',
      branchId: 'b1',
      branchName: 'KTDA House',
    };
    const message = 'on friday this week at around 3pm';
    const understanding = { intent: 'service_booking', entities: {} };
    const merged = mergeContext(previous, understanding, message);
    expect(merged.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(merged.time).toBe('15:00:00');
    const stepped = await advanceBooking({
      ctx,
      context: merged,
      understanding,
      userMessage: message,
      run,
    });
    expect(stepped.clarify).toMatch(/reserve/i);
    expect(stepped.clarify).not.toMatch(/what day/i);
    expect(calls.some((c) => c.name === 'check_service_availability')).toBe(true);
  });

  test('explains a taken slot and keeps the same day from 4pm the same day', async () => {
    const { run } = mockRun({
      check_service_availability: () => ({
        data: {
          available: false,
          staff: [],
          reasons: ['HOLD_CONFLICT'],
          suggestions: ['15:00', '16:30', '17:00'],
        },
        status: 'ok',
      }),
    });
    const previous = {
      ...emptyContext(),
      serviceId: 's2',
      serviceName: 'Deep Muscle Massage',
      branchId: 'b1',
      branchName: 'KTDA House',
      date: '2026-09-04',
    };
    const stepped = await advanceBooking({
      ctx,
      context: mergeContext(previous, { intent: 'service_booking', entities: {} }, '4pm the same day'),
      understanding: { intent: 'service_booking', entities: {} },
      userMessage: '4pm the same day',
      run,
    });
    expect(stepped.context.date).toBe('2026-09-04');
    expect(stepped.clarify).toMatch(/16:00 on 2026-09-04 is already taken/i);
    expect(stepped.clarify).toMatch(/16:30/);
    expect(stepped.clarify).toMatch(/which of those works/i);
    expect(stepped.clarify).not.toMatch(/^That time is not free/i);
  });

  test('lists free times when the customer asks what is free that day', async () => {
    const { run, calls } = mockRun({
      check_service_availability: () => ({
        data: {
          available: true,
          suggestions: ['09:00', '11:30', '14:00'],
          duration_minutes: 90,
          total_qualified: 3,
        },
        status: 'ok',
      }),
    });
    const previous = {
      ...emptyContext(),
      serviceId: 's2',
      serviceName: 'Locs',
      branchId: 'b1',
      branchName: 'KTDA House',
      date: '2026-09-11',
    };
    const stepped = await advanceBooking({
      ctx,
      context: mergeContext(previous, { intent: 'availability_check', entities: {} }, 'What time is free on that day?'),
      understanding: { intent: 'availability_check', entities: {} },
      userMessage: 'What time is free on that day?',
      run,
    });
    expect(stepped.context.date).toBe('2026-09-11');
    expect(stepped.context.time).toBeNull();
    expect(stepped.clarify).toMatch(/09:00/);
    expect(stepped.clarify).toMatch(/14:00/);
    expect(stepped.clarify).not.toMatch(/give a clock time/i);
    expect(calls.find((c) => c.name === 'check_service_availability').args.time).toBeUndefined();
  });

  test('offers later days when the requested day is full', async () => {
    const { run } = mockRun({
      check_service_availability: () => ({
        data: {
          available: false,
          staff: [],
          reasons: ['STAFF_BUSY'],
          suggestions: [],
          suggestions_by_day: [{ date: '2026-09-12', times: ['10:00', '11:00'] }],
          total_qualified: 2,
        },
        status: 'ok',
      }),
    });
    const previous = {
      ...emptyContext(),
      serviceId: 's2',
      serviceName: 'Locs',
      branchId: 'b1',
      branchName: 'KTDA House',
      date: '2026-09-11',
    };
    const stepped = await advanceBooking({
      ctx,
      context: mergeContext(previous, { intent: 'service_booking', entities: {} }, '3pm'),
      understanding: { intent: 'service_booking', entities: {} },
      userMessage: '3pm',
      run,
    });
    expect(stepped.clarify).toMatch(/15:00 on 2026-09-11 is already taken/i);
    expect(stepped.clarify).toMatch(/Later this week/);
    expect(stepped.clarify).toMatch(/2026-09-12 at 10:00/);
    expect(stepped.clarify).not.toMatch(/choose another clock time/i);
  });

  test('creates the hold when a Kenyan mobile is sent after yes', async () => {
    const webCtx = {
      tenantId: 't1',
      tenantCustomerId: null,
      displayName: 'Ada',
      channel: 'website',
      channelIdentifier: 'web:abc',
    };
    const { run, calls } = mockRun({
      create_booking_hold: () => ({ data: { hold_id: 'h1' }, status: 'ok' }),
      check_payment_status: () => ({ data: { confirmed: false, appointment_id: null }, status: 'ok' }),
      calculate_deposit: () => ({ data: { amount: 500, purpose: 'deposit' }, status: 'ok' }),
    });
    const awaiting = {
      ...emptyContext(),
      serviceId: 's1',
      serviceName: 'Deep Muscle Massage',
      branchId: 'b1',
      branchName: 'KTDA House',
      date: '2026-09-04',
      time: '15:00:00',
      staffId: 'u1',
      staffName: 'Jane',
      awaitingHoldConfirm: true,
    };
    const afterYes = await advanceBooking({
      ctx: webCtx,
      context: mergeContext(awaiting, { intent: 'unknown', entities: {} }, 'yes you can reserve it'),
      understanding: { intent: 'unknown', entities: {} },
      userMessage: 'yes you can reserve it',
      run,
    });
    expect(afterYes.clarify).toMatch(/mobile number/i);
    expect(calls.some((c) => c.name === 'create_booking_hold')).toBe(false);

    const afterPhone = await advanceBooking({
      ctx: webCtx,
      context: mergeContext(afterYes.context, { intent: 'unknown', entities: {} }, '0796161027'),
      understanding: { intent: 'unknown', entities: {} },
      userMessage: '0796161027',
      run,
    });
    expect(afterPhone.context.holdId).toBe('h1');
    expect(String(afterPhone.clarify || '')).not.toMatch(/what would you like to book/i);
    expect(calls.some((c) => c.name === 'create_booking_hold')).toBe(true);
  });

  test('releases the previous hold when a new clock time is sent', async () => {
    const { run, calls } = mockRun({
      release_booking_hold: () => ({ data: { holdId: 'h1', status: 'released' }, status: 'ok' }),
      check_service_availability: () => ({
        data: { available: true, staff: [{ staff_id: 'u1', name: 'Jane' }] },
        status: 'ok',
      }),
    });
    const holding = {
      ...emptyContext(),
      serviceId: 's1',
      serviceName: 'Haircut',
      branchId: 'b1',
      branchName: 'Westlands',
      date: '2026-09-03',
      time: '15:00:00',
      holdId: 'h1',
    };
    const stepped = await advanceBooking({
      ctx,
      context: mergeContext(holding, { intent: 'service_booking', entities: {} }, '4pm same day'),
      understanding: { intent: 'service_booking', entities: {} },
      userMessage: '4pm same day',
      run,
    });
    expect(calls.some((c) => c.name === 'release_booking_hold')).toBe(true);
    expect(stepped.context.holdId).toBeNull();
    expect(stepped.context.time).toBe('16:00:00');
    expect(stepped.clarify).toMatch(/reserve/i);
    expect(calls.some((c) => c.name === 'create_payment_request')).toBe(false);
  });

  test('moves the slot when the customer changes the date to the 5th', async () => {
    const { run, calls } = mockRun({
      check_service_availability: () => ({
        data: { available: true, staff: [{ staff_id: 'u1', name: 'Jane' }] },
        status: 'ok',
      }),
    });
    const awaiting = {
      ...emptyContext(),
      serviceId: 's2',
      serviceName: 'Deep Muscle Massage',
      branchId: 'b1',
      branchName: 'KTDA House',
      date: '2026-09-04',
      time: '10:00:00',
      staffId: 'u1',
      staffName: 'Jane',
      awaitingHoldConfirm: true,
    };
    const stepped = await advanceBooking({
      ctx,
      context: mergeContext(awaiting, { intent: 'booking_change', entities: {} }, 'change the date from 4th to 15th'),
      understanding: { intent: 'booking_change', entities: {} },
      userMessage: 'change the date from 4th to 15th',
      run,
    });
    expect(stepped.context.date).toBe('2026-09-15');
    expect(stepped.clarify).toMatch(/2026-09-15/);
    expect(stepped.clarify).toMatch(/reserve/i);
    expect(stepped.clarify).not.toMatch(/I can still hold/i);
    expect(calls.some((c) => c.name === 'check_service_availability')).toBe(true);
    expect(calls.some((c) => c.name === 'create_booking_hold')).toBe(false);
  });

  test('does not recreate a hold when the customer says ok clear', async () => {
    const { run, calls } = mockRun({
      release_booking_hold: () => ({ data: { holdId: 'h1', status: 'released' }, status: 'ok' }),
      check_service_availability: () => ({
        data: { available: true, staff: [{ staff_id: 'u1', name: 'Jane' }] },
        status: 'ok',
      }),
    });
    const holding = {
      ...emptyContext(),
      serviceId: 's1',
      serviceName: 'Haircut',
      branchId: 'b1',
      branchName: 'Westlands',
      date: '2026-09-03',
      time: '15:00:00',
      holdId: 'h1',
    };
    const stepped = await advanceBooking({
      ctx,
      context: mergeContext(holding, { intent: 'unknown', entities: {} }, 'ok clear'),
      understanding: { intent: 'unknown', entities: {} },
      userMessage: 'ok clear',
      run,
    });
    expect(wantsReplaceHold('ok clear')).toBe(true);
    expect(customerConfirmsHold('ok clear')).toBe(false);
    expect(customerConfirmsHold('ok')).toBe(true);
    expect(calls.some((c) => c.name === 'release_booking_hold')).toBe(true);
    expect(calls.some((c) => c.name === 'create_booking_hold')).toBe(false);
    expect(stepped.context.holdId).toBeNull();
    expect(stepped.clarify).toMatch(/reserve/i);
    expect(stepped.clarify).not.toMatch(/10-minute hold is in place/i);
  });

  test('Hello after a stuck Locs booking starts over instead of repeating no-staff copy', async () => {
    const { run, calls } = mockRun({
      check_service_availability: () => ({
        data: { available: false, staff: [], suggestions: [], suggestions_by_day: [], total_qualified: 0 },
        status: 'ok',
      }),
      release_booking_hold: () => ({ data: { status: 'released' }, status: 'ok' }),
    });
    const stuck = {
      ...emptyContext(),
      serviceId: 's2',
      serviceName: 'Locs',
      branchId: 'b1',
      branchName: 'KTDA House',
      date: '2026-09-11',
      slotPromptShown: true,
      bookingBlocked: 'no_staff',
      offeredServices: [{ service_id: 's2', name: 'Locs' }],
    };
    const merged = mergeContext(stuck, { intent: 'greeting', entities: {} }, 'Hello');
    expect(merged.serviceId).toBeNull();
    expect(merged.resetRequested).toBe(true);
    const stepped = await advanceBooking({
      ctx,
      context: merged,
      understanding: { intent: 'greeting', entities: {} },
      userMessage: 'Hello',
      run,
    });
    expect(stepped.context.serviceId).toBeNull();
    expect(stepped.context.serviceName).toBeNull();
    expect(stepped.clarify).toMatch(/start over/i);
    expect(stepped.clarify).not.toMatch(/Locs/i);
    expect(calls.some((c) => c.name === 'check_service_availability')).toBe(false);
  });

  test('Hair service after Locs searches the new service instead of repeating Locs', async () => {
    const { run, calls } = mockRun({
      search_services: (args) => {
        const q = String(args?.query || '').toLowerCase();
        if (q.includes('hair')) {
          return { data: [{ service_id: 's3', name: 'Hair service' }], status: 'ok' };
        }
        return { data: [{ service_id: 's2', name: 'Locs' }], status: 'ok' };
      },
      check_service_availability: (args) => ({
        data: {
          available: true,
          suggestions: args.serviceId === 's3' ? ['10:00', '14:00'] : [],
          suggestions_by_day: [],
          total_qualified: args.serviceId === 's3' ? 2 : 0,
          duration_minutes: 60,
        },
        status: 'ok',
      }),
    });
    const stuck = {
      ...emptyContext(),
      serviceId: 's2',
      serviceName: 'Locs',
      branchId: 'b1',
      branchName: 'KTDA House',
      date: '2026-09-11',
      slotPromptShown: true,
      bookingBlocked: 'no_staff',
      offeredServices: [
        { service_id: 's2', name: 'Locs' },
        { service_id: 's3', name: 'Hair service' },
      ],
    };
    const understanding = { intent: 'service_booking', entities: { service: 'Hair service' } };
    const stepped = await advanceBooking({
      ctx,
      context: mergeContext(stuck, understanding, 'Hair service'),
      understanding,
      userMessage: 'Hair service',
      run,
    });
    expect(stepped.context.serviceName).toBe('Hair service');
    expect(stepped.context.serviceId).toBe('s3');
    expect(stepped.clarify).toMatch(/Hair service/);
    expect(stepped.clarify).not.toMatch(/No stylist at this branch is assigned to Locs/i);
    const availability = calls.find((c) => c.name === 'check_service_availability');
    expect(availability.args.serviceId).toBe('s3');
  });

  test('start over releases a hold and clears booking context', async () => {
    const { run, calls } = mockRun({
      release_booking_hold: () => ({ data: { holdId: 'h1', status: 'released' }, status: 'ok' }),
    });
    const holding = {
      ...emptyContext(),
      serviceId: 's2',
      serviceName: 'Locs',
      branchId: 'b1',
      date: '2026-09-11',
      holdId: 'h1',
    };
    const stepped = await advanceBooking({
      ctx,
      context: mergeContext(holding, { intent: 'unknown', entities: {} }, 'start over'),
      understanding: { intent: 'unknown', entities: {} },
      userMessage: 'start over',
      run,
    });
    expect(calls.some((c) => c.name === 'release_booking_hold')).toBe(true);
    expect(stepped.context.holdId).toBeNull();
    expect(stepped.context.serviceId).toBeNull();
    expect(stepped.clarify).toMatch(/start over/i);
  });
});
