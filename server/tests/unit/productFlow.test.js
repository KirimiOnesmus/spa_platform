'use strict';

const { AI_WORKFLOW_STATE } = require('../../src/config/constants');
const { fallbackUnderstand } = require('../../src/modules/ai/fallbackUnderstand');
const { isProductTrack, extractQuantity, mergeProductContext, advanceProduct } = require('../../src/modules/ai/productFlow');
const { isBookingTrack, emptyContext } = require('../../src/modules/ai/bookingFlow');
const { availableFromOnHand } = require('../../src/utils/productReservationMath');

function mockRun(handlers) {
  const calls = [];
  async function run(name, args) {
    calls.push({ name, args });
    return handlers[name] ? handlers[name](args) : { error: `missing ${name}`, status: 'error' };
  }
  return { run, calls };
}

describe('Product reservation math', () => {
  test('available stock never goes below zero', () => {
    expect(availableFromOnHand(5, 2)).toBe(3);
    expect(availableFromOnHand(2, 5)).toBe(0);
    expect(availableFromOnHand(null, 1)).toBe(0);
  });
});

describe('Product vs booking intent', () => {
  test('routes stock questions to products, not booking', () => {
    const understood = fallbackUnderstand('do you have shampoo in stock');
    expect(understood.intent).toBe('product_information');
    expect(understood.requested_action).toBe('search_products');
    expect(isBookingTrack(understood, emptyContext())).toBe(false);
    expect(isProductTrack(understood, emptyContext())).toBe(true);
  });

  test('reserve oil is a product hold, reserve haircut is a booking', () => {
    const oil = fallbackUnderstand('reserve this oil');
    expect(oil.intent).toBe('product_information');
    const cut = fallbackUnderstand('reserve a haircut');
    expect(cut.intent).toBe('service_booking');
    expect(isBookingTrack(cut, emptyContext())).toBe(true);
    expect(isProductTrack(cut, emptyContext())).toBe(false);
  });

  test('order status is not treated as a booking reserve', () => {
    const understood = fallbackUnderstand('where is my order');
    expect(understood.intent).toBe('order_information');
    expect(understood.requested_action).toBe('get_order_status');
  });

  test('extracts quantity from qty 2, not from a clock time', () => {
    expect(extractQuantity('qty 2')).toBe(2);
    expect(extractQuantity('3 bottles')).toBe(3);
    expect(extractQuantity('Around 3pm')).toBeNull();
  });
});

describe('Product AI conversation steps', () => {
  const ctx = { tenantId: 't1', tenantCustomerId: 'c1' };

  test('asks before reserving and does not create a paid order', async () => {
    const { run, calls } = mockRun({
      search_products: () => ({
        data: [{ product_id: 'p1', name: 'Argan oil', unit_price: 800, available: 4 }],
        status: 'ok',
      }),
      check_product_inventory: () => ({
        data: { product_id: 'p1', name: 'Argan oil', unit_price: 800, available: 4 },
        status: 'ok',
      }),
    });
    const understanding = { intent: 'product_information', entities: { product: 'oil' } };
    const merged = mergeProductContext(emptyContext(), understanding, 'do you have oil');
    const stepped = await advanceProduct({
      ctx,
      context: merged,
      understanding,
      userMessage: 'do you have oil',
      run,
    });
    expect(stepped.workflowState).toBe(AI_WORKFLOW_STATE.PRODUCT_SELECTED);
    expect(stepped.context.productId).toBe('p1');
    expect(stepped.clarify).toMatch(/not a paid order/i);
    expect(calls.some((c) => c.name === 'create_product_reservation')).toBe(false);
    expect(calls.some((c) => c.name === 'create_order')).toBe(false);
  });

  test('creates a 10-minute stock hold after yes', async () => {
    const { run, calls } = mockRun({
      check_product_inventory: () => ({
        data: { product_id: 'p1', name: 'Argan oil', unit_price: 800, available: 4 },
        status: 'ok',
      }),
      create_product_reservation: () => ({
        data: { reservation_id: 'r1', quantity: 1, product_name: 'Argan oil' },
        status: 'ok',
      }),
    });
    const stepped = await advanceProduct({
      ctx,
      context: {
        productId: 'p1',
        productName: 'Argan oil',
        quantity: 1,
        awaitingProductReserve: true,
        track: 'product',
      },
      understanding: { intent: 'product_information', entities: {} },
      userMessage: 'yes',
      run,
    });
    expect(stepped.workflowState).toBe(AI_WORKFLOW_STATE.PRODUCT_RESERVED);
    expect(stepped.context.reservationId).toBe('r1');
    expect(stepped.clarify).toMatch(/not a paid order/i);
    expect(calls.map((c) => c.name)).toContain('create_product_reservation');
  });

  test('get_order_status is used for order lookup and does not invent a sale', async () => {
    const { run, calls } = mockRun({
      get_order_status: () => ({
        data: { orders: [{ order_id: 'o1', status: 'preparing', total_amount: 1200 }] },
        status: 'ok',
      }),
    });
    const understanding = { intent: 'order_information', entities: {} };
    const stepped = await advanceProduct({
      ctx,
      context: emptyContext(),
      understanding,
      userMessage: 'where is my order',
      run,
    });
    expect(stepped.workflowState).toBe(AI_WORKFLOW_STATE.ORDER_LOOKUP);
    expect(stepped.clarify).toMatch(/preparing/i);
    expect(calls.map((c) => c.name)).toEqual(['get_order_status']);
  });
});
