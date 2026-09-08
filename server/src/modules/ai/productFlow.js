'use strict';

const aiConfig = require('../../config/ai');
const { AI_WORKFLOW_STATE } = require('../../config/constants');
const { customerConfirmsHold } = require('./fallbackUnderstand');
const { pickByName } = require('./bookingFlow');

function emptyProductContext(previous = {}) {
  return {
    ...previous,
    track: previous.track || null,
    productId: previous.productId || null,
    productName: previous.productName || null,
    productQuery: previous.productQuery || null,
    quantity: previous.quantity || 1,
    availableQty: previous.availableQty ?? null,
    reservationId: previous.reservationId || null,
    awaitingProductReserve: Boolean(previous.awaitingProductReserve),
  };
}

function isProductIntent(intent) {
  return intent === 'product_information' || intent === 'order_information';
}

function isProductTrack(understanding, context) {
  if (understanding?.intent === 'human_handoff') return false;
  if (understanding?.intent === 'service_booking' || understanding?.intent === 'availability_check') {
    return false;
  }
  if (isProductIntent(understanding?.intent)) return true;
  return Boolean(
    context?.track === 'product'
    || context?.productId
    || context?.reservationId
    || context?.awaitingProductReserve,
  );
}

function extractQuantity(text) {
  const raw = String(text || '');
  const qtyWord = raw.match(/\b(?:qty|quantity|x)\s*(\d{1,2})\b/i);
  if (qtyWord) {
    const n = Number(qtyWord[1]);
    if (n >= 1 && n <= 99) return n;
  }
  const withUnit = raw.match(/\b(\d{1,2})\s*(bottles?|jars?|items?|units?|pcs|pieces)\b/i);
  if (withUnit) {
    const n = Number(withUnit[1]);
    if (n >= 1 && n <= 99) return n;
  }
  return null;
}

function mergeProductContext(previous, understanding, userMessage) {
  const next = emptyProductContext(previous);
  const entities = understanding?.entities || {};
  if (entities.product) next.productQuery = entities.product;
  const qty = entities.quantity != null ? Number(entities.quantity) : extractQuantity(userMessage);
  if (Number.isInteger(qty) && qty >= 1 && qty <= 99) next.quantity = qty;
  if (isProductIntent(understanding?.intent) || next.productId || next.productQuery) {
    next.track = understanding?.intent === 'order_information' ? 'order' : 'product';
  }
  return next;
}

function productQuery(context, userMessage, understanding) {
  if (context.productQuery && context.productQuery !== userMessage) return context.productQuery;
  if (understanding?.entities?.product) return understanding.entities.product;
  return userMessage;
}

async function advanceProduct({ ctx, context, understanding, userMessage, run }) {
  const next = mergeProductContext(context, understanding, userMessage);
  next.missing = null;

  if (understanding?.intent === 'order_information' || next.track === 'order') {
    const result = await run('get_order_status', {
      orderId: understanding?.entities?.order_id || null,
    });
    const orders = result?.data?.orders || (result?.data?.order_id ? [result.data] : []);
    next.track = 'order';
    if (!orders.length) {
      return {
        context: next,
        clarify: result?.data?.note || 'I do not have an order for this chat customer.',
        workflowState: AI_WORKFLOW_STATE.ORDER_LOOKUP,
        facts: { appointmentExists: false, paymentConfirmed: false },
      };
    }
    const latest = orders[0];
    return {
      context: next,
      clarify: `Your latest order is ${latest.status}. Total KES ${Number(latest.total_amount || 0).toLocaleString()}. This is live status from the system.`,
      workflowState: AI_WORKFLOW_STATE.ORDER_LOOKUP,
      facts: { appointmentExists: false, paymentConfirmed: false },
    };
  }

  if (next.reservationId) {
    return {
      context: next,
      clarify: `I am holding ${next.quantity} ${next.productName || 'item(s)'} for ${aiConfig.draftExpiryMinutes} minutes. That is not a paid order.`,
      workflowState: AI_WORKFLOW_STATE.PRODUCT_RESERVED,
      facts: { appointmentExists: false, paymentConfirmed: false },
    };
  }

  if (!next.productId) {
    const result = await run('search_products', { query: productQuery(next, userMessage, understanding) });
    const products = Array.isArray(result?.data) ? result.data : [];
    const matched = pickByName(products, next.productQuery)
      || pickByName(products, understanding?.entities?.product)
      || pickByName(products, userMessage);
    if (!matched) {
      next.missing = 'product';
      const names = products.slice(0, 8).map((p) => p.name).filter(Boolean);
      return {
        context: next,
        clarify: names.length
          ? `Which product do you mean? ${names.join(', ')}.`
          : 'Which product are you asking about?',
        workflowState: AI_WORKFLOW_STATE.DISCOVERY,
        facts: { appointmentExists: false, paymentConfirmed: false },
      };
    }
    next.productId = matched.product_id;
    next.productName = matched.name;
    next.track = 'product';
  }

  const stock = await run('check_product_inventory', { productId: next.productId });
  const available = Number(stock?.data?.available);
  if (stock?.error || !Number.isFinite(available)) {
    return {
      context: next,
      clarify: 'I could not read live stock for that product.',
      workflowState: AI_WORKFLOW_STATE.PRODUCT_SELECTED,
      facts: { appointmentExists: false, paymentConfirmed: false },
    };
  }
  next.availableQty = available;
  if (available < 1) {
    next.awaitingProductReserve = false;
    return {
      context: next,
      clarify: `${next.productName} is not available right now. I do not invent stock.`,
      workflowState: AI_WORKFLOW_STATE.PRODUCT_SELECTED,
      facts: { appointmentExists: false, paymentConfirmed: false },
    };
  }

  const qty = next.quantity || 1;
  if (qty > available) {
    next.awaitingProductReserve = false;
    return {
      context: next,
      clarify: `Only ${available} of ${next.productName} is available. How many would you like?`,
      workflowState: AI_WORKFLOW_STATE.PRODUCT_SELECTED,
      facts: { appointmentExists: false, paymentConfirmed: false },
    };
  }

  if (!customerConfirmsHold(userMessage)) {
    next.awaitingProductReserve = true;
    return {
      context: next,
      clarify: `${next.productName} has ${available} available at KES ${Number(stock.data.unit_price || 0).toLocaleString()}. I can hold ${qty} for ${aiConfig.draftExpiryMinutes} minutes. That is not a paid order. Should I reserve it?`,
      workflowState: AI_WORKFLOW_STATE.PRODUCT_SELECTED,
      facts: { appointmentExists: false, paymentConfirmed: false },
    };
  }

  const reserved = await run('create_product_reservation', {
    productId: next.productId,
    quantity: qty,
  });
  if (reserved?.data?.reservation_id) {
    next.reservationId = reserved.data.reservation_id;
    next.awaitingProductReserve = false;
    return {
      context: next,
      clarify: `I held ${qty} ${next.productName} for ${aiConfig.draftExpiryMinutes} minutes. This is not a paid order and does not confirm a sale.`,
      workflowState: AI_WORKFLOW_STATE.PRODUCT_RESERVED,
      facts: { appointmentExists: false, paymentConfirmed: false },
    };
  }
  next.awaitingProductReserve = false;
  return {
    context: next,
    clarify: reserved?.error || 'I could not reserve that product from live stock.',
    workflowState: AI_WORKFLOW_STATE.PRODUCT_SELECTED,
    facts: { appointmentExists: false, paymentConfirmed: false },
  };
}

module.exports = {
  emptyProductContext,
  isProductTrack,
  extractQuantity,
  mergeProductContext,
  advanceProduct,
};
