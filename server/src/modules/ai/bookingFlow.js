'use strict';

const aiConfig = require('../../config/ai');
const { AI_WORKFLOW_STATE } = require('../../config/constants');
const { resolveHighlightedService, pickFromOffered } = require('./offeredServices');
const { pickNamedRow } = require('./tools/catalogueSearch');
const { extractDate, extractTime, coerceClockTime, customerConfirmsHold, wantsBooking, wantsReplaceHold, wantsChangeSlot, asksForOpenTimes, looksLikeCatalogueList, looksLikeServicePick, wantsResetConversation } = require('./fallbackUnderstand');
const { normalizePhone } = require('../../utils/phone');
const { advancePayment } = require('./paymentFlow');

function emptyContext() {
  return {
    serviceId: null,
    serviceName: null,
    branchId: null,
    branchName: null,
    staffId: null,
    staffName: null,
    date: null,
    time: null,
    holdId: null,
    phone: null,
    awaitingHoldConfirm: false,
    offeredServices: [],
    bookingBlocked: null,
    slotPromptShown: false,
    resetRequested: false,
  };
}

function parseContext(raw) {
  if (!raw) return emptyContext();
  if (typeof raw === 'object') return { ...emptyContext(), ...raw };
  try {
    return { ...emptyContext(), ...JSON.parse(raw) };
  } catch {
    return emptyContext();
  }
}

function isBookingIntent(intent) {
  return intent === 'service_booking' || intent === 'availability_check' || intent === 'booking_change';
}

function hasBookingProgress(context) {
  return Boolean(
    context?.serviceId
    || context?.branchId
    || context?.date
    || context?.time
    || context?.holdId
    || context?.awaitingHoldConfirm
    || context?.resetRequested
  );
}

function isBookingTrack(understanding, context, userMessage, history) {
  if (understanding?.intent === 'human_handoff') return false;
  if (understanding?.intent === 'product_information' || understanding?.intent === 'order_information') return false;
  if (wantsResetConversation(userMessage) && hasBookingProgress(context)) return true;
  if (looksLikeCatalogueList(userMessage) && !understanding?.entities?.service && !context?.serviceId) {
    return Boolean(context.holdId || context.awaitingHoldConfirm);
  }
  if (wantsBooking(userMessage) && understanding?.intent !== 'business_information') return true;
  if (understanding?.entities?.service) return true;
  if (resolveHighlightedService({ userMessage, understanding, context, history })) return true;
  if (understanding?.intent === 'service_information' || understanding?.intent === 'business_information' || understanding?.intent === 'greeting') {
    return Boolean(context.holdId || context.awaitingHoldConfirm);
  }
  if (context.holdId || context.awaitingHoldConfirm) return true;
  if (context.serviceId && (asksForOpenTimes(userMessage) || extractTime(userMessage) || extractDate(userMessage, new Date(), context.date) || wantsChangeSlot(userMessage) || looksLikeServicePick(userMessage))) {
    return true;
  }
  if (context.serviceId && understanding?.intent === 'service_booking') return true;
  return isBookingIntent(understanding?.intent);
}

function hasPhone(context, ctx) {
  return Boolean(resolvePhone(context, ctx) || ctx.tenantCustomerId);
}

function resolvePhone(context, ctx) {
  return normalizePhone(context.phone)
    || normalizePhone(ctx.channelIdentifier)
    || null;
}

function mergeContext(previous, understanding, userMessage) {
  if (wantsResetConversation(userMessage) && hasBookingProgress(previous) && !extractTime(userMessage) && !extractDate(userMessage, new Date(), previous?.date)) {
    return {
      ...emptyContext(),
      offeredServices: previous.offeredServices || [],
      holdId: previous.holdId || null,
      resetRequested: true,
    };
  }
  const next = { ...emptyContext(), ...previous, resetRequested: false };
  const entities = understanding?.entities || {};
  if (entities.service) next.serviceQuery = entities.service;
  if (entities.branch) next.branchQuery = entities.branch;
  else if (next.serviceId && !next.branchId && !extractDate(userMessage, new Date(), next.date) && !extractTime(userMessage) && !customerConfirmsHold(userMessage) && !wantsChangeSlot(userMessage) && !wantsResetConversation(userMessage) && looksLikeServicePick(userMessage)) {
    next.branchQuery = String(userMessage || '').trim() || next.branchQuery;
  }
  const previousDate = next.date;
  const date = entities.date || extractDate(userMessage, new Date(), next.date);
  const time = coerceClockTime(entities.time) || extractTime(userMessage);
  if (date) next.date = date;
  else if (wantsChangeSlot(userMessage) && !time) next.date = null;
  if (time) {
    next.time = time;
    next.awaitingHoldConfirm = false;
    next.staffId = null;
    next.staffName = null;
  } else if (asksForOpenTimes(userMessage)) {
    next.time = null;
    next.awaitingHoldConfirm = false;
    next.staffId = null;
    next.staffName = null;
  }
  if (next.date !== previousDate) {
    next.awaitingHoldConfirm = false;
    next.staffId = null;
    next.staffName = null;
  }
  if (entities.phone && normalizePhone(entities.phone)) next.phone = normalizePhone(entities.phone);
  const fromMessage = normalizePhone(userMessage);
  if (fromMessage) next.phone = fromMessage;
  return next;
}

function pickByName(rows, name, labelKey = 'name') {
  if (!Array.isArray(rows) || !rows.length) return null;
  if (!name) return rows.length === 1 ? rows[0] : null;
  return pickNamedRow(rows, name, [labelKey]);
}

function clockLabel(value) {
  return String(value || '').slice(0, 5);
}

function availabilityCopy({
  date,
  time,
  serviceName,
  reasons = [],
  suggestions = [],
  suggestionsByDay = [],
  totalQualified = null,
}) {
  const clock = clockLabel(time) || 'that time';
  const day = date || 'that day';
  const service = serviceName || 'that service';
  let hint = '';
  if (suggestions.length) {
    hint = ` Free times on that day: ${suggestions.join(', ')}. Which of those works?`;
  } else if (suggestionsByDay.length) {
    const later = suggestionsByDay
      .map((entry) => `${entry.date} at ${entry.times.join(', ')}`)
      .join('; ');
    hint = ` Nothing is free on that day. Later this week: ${later}.`;
  } else if (Number(totalQualified) === 0) {
    hint = ' No stylist at this branch is assigned to this service yet. A team member can help, or pick another service.';
  } else {
    hint = ' I could not find another free slot this week. Try another day, or a team member can help.';
  }
  if (reasons.includes('HOLD_CONFLICT') || reasons.includes('STAFF_BUSY')) {
    return `${clock} on ${day} is already taken for ${service}.${hint}`;
  }
  if (reasons.includes('OUTSIDE_BOOKING_WINDOW')) {
    return `${clock} on ${day} is too soon or has already passed.${hint}`;
  }
  if (reasons.includes('STAFF_NOT_SCHEDULED') || reasons.includes('STAFF_NOT_QUALIFIED')) {
    return `No staff is free for ${service} at ${clock} on ${day}.${hint}`;
  }
  if (reasons.includes('BRANCH_CLOSED')) {
    return `The branch is closed on ${day}.${hint}`;
  }
  return `${clock} on ${day} is not free for ${service}.${hint}`;
}

function openTimesCopy({
  date,
  serviceName,
  durationMinutes,
  totalQualified,
  suggestions = [],
  suggestionsByDay = [],
}) {
  const service = serviceName || 'that service';
  const duration = durationMinutes ? ` (${durationMinutes} min)` : '';
  const team = Number(totalQualified) > 0
    ? ` ${totalQualified} stylist${Number(totalQualified) === 1 ? '' : 's'} can do this.`
    : '';
  if (suggestions.length) {
    return `On ${date}${duration} these times are free for ${service}:${team} ${suggestions.join(', ')}. Which time works?`;
  }
  if (suggestionsByDay.length) {
    const later = suggestionsByDay
      .map((entry) => `${entry.date} at ${entry.times.join(', ')}`)
      .join('; ');
    return `No free times for ${service} on ${date}.${team} Later this week: ${later}.`;
  }
  if (Number(totalQualified) === 0) {
    return `No stylist at this branch is assigned to ${service} yet. A team member can help, or pick another service.`;
  }
  return `I could not find a free slot for ${service} on ${date} or later this week. Try another day, or a team member can help.`;
}

function wantsDifferentService(userMessage, context, understanding) {
  if (!context?.serviceId) return false;
  if (normalizePhone(userMessage)) return false;
  if (understanding?.entities?.branch) return false;
  if (!context.branchId) return false;
  if (extractTime(userMessage) || asksForOpenTimes(userMessage) || customerConfirmsHold(userMessage) || wantsChangeSlot(userMessage) || wantsResetConversation(userMessage)) {
    return false;
  }
  if (extractDate(userMessage, new Date()) && !understanding?.entities?.service) return false;

  const current = String(context.serviceName || '').toLowerCase();
  const offered = Array.isArray(context.offeredServices) ? context.offeredServices : [];
  const picked = pickFromOffered(userMessage, offered) || pickFromOffered(understanding?.entities?.service, offered);
  if (picked?.name) {
    const name = picked.name.toLowerCase();
    if (picked.service_id && picked.service_id === context.serviceId) return false;
    if (name === current || (current && (current.includes(name) || name.includes(current)))) return false;
    return true;
  }

  const named = String(understanding?.entities?.service || '').trim();
  if (!named) return false;
  const raw = named.toLowerCase();
  if (raw === current || current.includes(raw) || raw.includes(current)) return false;
  return looksLikeServicePick(userMessage);
}

function serviceQuery(context, userMessage, understanding, history) {
  const highlighted = resolveHighlightedService({ userMessage, understanding, context, history });
  if (highlighted?.name) return highlighted.name;
  if (context.serviceQuery && context.serviceQuery !== userMessage) return context.serviceQuery;
  if (understanding?.entities?.service) return understanding.entities.service;
  return '';
}

async function advanceBooking({ ctx, context, understanding, userMessage, run, history = [] }) {
  const next = { ...context };
  next.missing = null;
  let replaceHoldId = null;

  if (next.resetRequested || (wantsResetConversation(userMessage) && hasBookingProgress(next))) {
    if (next.holdId) {
      await run('release_booking_hold', { holdId: next.holdId });
    }
    const fresh = emptyContext();
    fresh.offeredServices = next.offeredServices || [];
    return {
      context: fresh,
      clarify: 'Sure — we can start over. What would you like to book or ask about?',
      workflowState: AI_WORKFLOW_STATE.NEW,
    };
  }

  if (wantsDifferentService(userMessage, next, understanding)) {
    next.serviceId = null;
    next.serviceName = null;
    next.serviceQuery = understanding?.entities?.service || userMessage;
    next.time = null;
    next.staffId = null;
    next.staffName = null;
    next.awaitingHoldConfirm = false;
    next.bookingBlocked = null;
    next.slotPromptShown = false;
  }

  const phoneOnly = Boolean(normalizePhone(userMessage));
  const newClock = Boolean(
    extractTime(userMessage)
    || extractDate(userMessage, new Date(), next.date)
    || wantsChangeSlot(userMessage)
  );
  if (next.holdId && !phoneOnly && (newClock || wantsReplaceHold(userMessage))) {
    replaceHoldId = next.holdId;
    await run('release_booking_hold', { holdId: next.holdId });
    next.holdId = null;
    next.paymentId = null;
    next.awaitingHoldConfirm = false;
    next.staffId = null;
    next.staffName = null;
  } else if (next.holdId) {
    return advancePayment({ ctx, context: next, userMessage, run });
  }

  if (!next.serviceId) {
    const highlighted = resolveHighlightedService({ userMessage, understanding, context: next, history });
    if (highlighted?.service_id) {
      next.serviceId = highlighted.service_id;
      next.serviceName = highlighted.name;
    } else {
      const hint = highlighted?.name || serviceQuery(next, userMessage, understanding, history);
      const result = await run('search_services', { query: hint });
      let services = Array.isArray(result?.data) ? result.data : [];
      let matched = pickByName(services, hint)
        || pickByName(services, next.serviceQuery)
        || pickByName(services, understanding?.entities?.service)
        || pickByName(services, userMessage)
        || pickByName(highlighted ? [highlighted] : [], hint);
      if (!matched && services.length === 1) matched = services[0];
      if (!matched && hint) {
        const all = await run('search_services', { query: '' });
        services = Array.isArray(all?.data) ? all.data : services;
        matched = pickByName(services, userMessage) || pickByName(services, hint);
      }
      if (!matched && services.length === 1) matched = services[0];
      if (matched?.service_id) {
        next.serviceId = matched.service_id;
        next.serviceName = matched.name;
      } else {
        next.missing = 'service';
        const names = (next.offeredServices?.length ? next.offeredServices : services)
          .slice(0, 8)
          .map((s) => s.name)
          .filter(Boolean);
        return {
          context: next,
          clarify: names.length
            ? `Which service would you like? ${names.join(', ')}.`
            : 'Which service would you like to book?',
          workflowState: AI_WORKFLOW_STATE.DISCOVERY,
        };
      }
    }
  }

  if (!next.branchId) {
    const result = await run('get_branch_information', {});
    const branches = Array.isArray(result?.data) ? result.data : [];
    const matched = pickByName(branches, next.branchQuery)
      || pickByName(branches, understanding?.entities?.branch)
      || pickByName(branches, userMessage)
      || (branches.length === 1 ? branches[0] : null);
    if (matched) {
      next.branchId = matched.branch_id;
      next.branchName = matched.name;
    } else {
      next.missing = 'branch';
      const names = branches.map((b) => b.name).filter(Boolean);
      return {
        context: next,
        clarify: names.length
          ? `Which branch would you like for ${next.serviceName || 'that service'}? ${names.join(', ')}.`
          : 'Which branch would you like?',
        workflowState: AI_WORKFLOW_STATE.SERVICE_SELECTED,
      };
    }
  }

  if (!next.date) {
    next.missing = 'date';
    return {
      context: next,
      clarify: `What day would you like ${next.serviceName || 'the service'} at ${next.branchName || 'the branch'}? You can say Friday this week, tomorrow, or 3pm on Friday.`,
      workflowState: AI_WORKFLOW_STATE.BRANCH_SELECTED,
    };
  }

  if (!next.time) {
    const dateThisTurn = Boolean(
      extractDate(userMessage, new Date())
      || understanding?.entities?.date
    );
    const shouldListSlots = asksForOpenTimes(userMessage) || dateThisTurn || !next.slotPromptShown;
    if (next.bookingBlocked === 'no_staff' && !asksForOpenTimes(userMessage) && !dateThisTurn) {
      next.missing = 'service';
      return {
        context: next,
        clarify: `I still cannot book ${next.serviceName} at ${next.branchName || 'this branch'} because no stylist is assigned. Pick another service, or say start over.`,
        workflowState: AI_WORKFLOW_STATE.SERVICE_SELECTED,
      };
    }
    if (!shouldListSlots) {
      next.missing = 'time';
      return {
        context: next,
        clarify: `What time would you like ${next.serviceName} on ${next.date}? Or say start over to begin again.`,
        workflowState: AI_WORKFLOW_STATE.BRANCH_SELECTED,
      };
    }
    const availability = await run('check_service_availability', {
      serviceId: next.serviceId,
      branchId: next.branchId,
      date: next.date,
      excludeHoldId: replaceHoldId || null,
    });
    const data = availability?.data || {};
    next.missing = 'time';
    next.slotPromptShown = true;
    if (Number(data.total_qualified) === 0 && !(data.suggestions || []).length && !(data.suggestions_by_day || []).length) {
      next.bookingBlocked = 'no_staff';
    } else {
      next.bookingBlocked = null;
    }
    return {
      context: next,
      clarify: openTimesCopy({
        date: next.date,
        serviceName: next.serviceName,
        durationMinutes: data.duration_minutes,
        totalQualified: data.total_qualified,
        suggestions: data.suggestions || [],
        suggestionsByDay: data.suggestions_by_day || [],
      }),
      workflowState: AI_WORKFLOW_STATE.BRANCH_SELECTED,
    };
  }

  if (!next.awaitingHoldConfirm || !next.staffId) {
    const availability = await run('check_service_availability', {
      serviceId: next.serviceId,
      branchId: next.branchId,
      date: next.date,
      time: next.time,
      excludeHoldId: replaceHoldId || null,
    });
    const data = availability?.data;
    if (!data?.available || !data.staff?.length) {
      next.staffId = null;
      next.staffName = null;
      next.awaitingHoldConfirm = false;
      next.missing = 'time';
      const busyTime = next.time;
      next.time = null;
      return {
        context: next,
        clarify: availabilityCopy({
          date: next.date,
          time: busyTime,
          serviceName: next.serviceName,
          reasons: data?.reasons || [],
          suggestions: data?.suggestions || [],
          suggestionsByDay: data?.suggestions_by_day || [],
          totalQualified: data?.total_qualified,
        }),
        workflowState: AI_WORKFLOW_STATE.BRANCH_SELECTED,
      };
    }
    next.staffId = data.staff[0].staff_id;
    next.staffName = data.staff[0].name || null;
    next.awaitingHoldConfirm = true;
    if (!customerConfirmsHold(userMessage)) {
      next.missing = 'confirm';
      return {
        context: next,
        clarify: `I found ${next.serviceName} at ${next.branchName} on ${next.date} at ${next.time.slice(0, 5)} with ${next.staffName || 'a stylist'}. I can hold it for ${aiConfig.draftExpiryMinutes} minutes. That is not a confirmed booking. Would you like me to reserve it?`,
        workflowState: AI_WORKFLOW_STATE.TIME_SELECTED,
      };
    }
  }

  if (next.awaitingHoldConfirm) {
    const sentPhone = Boolean(normalizePhone(userMessage));
    if (!customerConfirmsHold(userMessage) && !sentPhone) {
      return {
        context: next,
        clarify: `I can still hold ${next.serviceName || 'that service'} at ${next.branchName || 'the branch'} on ${next.date} at ${String(next.time || '').slice(0, 5)} for ${aiConfig.draftExpiryMinutes} minutes. Reply yes, or send the mobile number to use.`,
        workflowState: AI_WORKFLOW_STATE.TIME_SELECTED,
      };
    }
    if (!hasPhone(next, ctx) && !ctx.tenantCustomerId) {
      next.missing = 'phone';
      const digits = String(userMessage || '').replace(/\D/g, '');
      return {
        context: next,
        clarify: digits.length >= 8
          ? 'I could not read that mobile number. Send it like 0712 000 000 or +254712000000.'
          : 'Please send the mobile number to use for this hold. The hold is still not a confirmed booking.',
        workflowState: AI_WORKFLOW_STATE.TIME_SELECTED,
      };
    }
    const hold = await run('create_booking_hold', {
      serviceId: next.serviceId,
      branchId: next.branchId,
      staffId: next.staffId,
      scheduledDate: next.date,
      scheduledTime: next.time,
      customerPhone: resolvePhone(next, ctx),
      customerName: ctx.displayName,
      replaceHoldId: replaceHoldId || next.holdId,
    });
    if (hold?.data?.hold_id) {
      next.holdId = hold.data.hold_id;
      next.awaitingHoldConfirm = false;
      next.missing = null;
      return advancePayment({ ctx, context: next, userMessage: '', run });
    }
    next.awaitingHoldConfirm = false;
    next.staffId = null;
    return {
      context: next,
      clarify: 'I could not hold that slot. I can check another time, or a team member can help.',
      workflowState: AI_WORKFLOW_STATE.TIME_SELECTED,
    };
  }

  return {
    context: next,
    clarify: next.holdId
      ? 'A hold is already in place. It is not a confirmed booking until payment is verified.'
      : null,
    workflowState: next.holdId ? AI_WORKFLOW_STATE.HOLD_CREATED : AI_WORKFLOW_STATE.TIME_SELECTED,
  };
}

module.exports = {
  emptyContext,
  parseContext,
  isBookingTrack,
  hasBookingProgress,
  mergeContext,
  coerceClockTime,
  advanceBooking,
  pickByName,
  wantsReplaceHold,
};
