'use strict';

const { wantsHumanHandoff } = require('../../utils/conversationMath');
const { AI_FIRST_TOOLS } = require('../../config/constants');
const { significantTokens } = require('./tools/catalogueSearch');
const { normalizePhone } = require('../../utils/phone');

const INTENTS = new Set([
  'greeting',
  'business_information',
  'service_information',
  'service_booking',
  'availability_check',
  'booking_change',
  'booking_cancellation',
  'payment_request',
  'payment_status',
  'order_information',
  'product_information',
  'human_handoff',
  'unknown',
]);

function clampConfidence(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.min(1, Math.max(0, n));
}

function asString(value) {
  if (value == null) return null;
  const text = String(value).trim();
  return text || null;
}

function asNamedItem(value) {
  const text = asString(value);
  if (!text) return null;
  return significantTokens(text).length ? text : null;
}

function wantsBooking(text) {
  const t = String(text || '').toLowerCase();
  if (/\b(available|availability|slot|free|book|booking|appointment|schedule|reserve|hold|bookisha|booki|nipangie)\b/.test(t)) {
    return true;
  }
  if (/\b(list|show|menu|offer|gani|nini|mkona|mnatoa)\b/.test(t) && !/\b(book|booking|bookisha|booki)\b/.test(t)) {
    return false;
  }
  if (/\b(want|wanna|wanted|i'?d like|id like|i would like|let'?s|lets|let us|let do|i'?ll take|ill take|i'?ll do|go with|get me)\b/.test(t)) {
    return true;
  }
  return /\b(unaeza|unaweza|naeza|naweza|ninaweza|nataka|ninataka|nahitaji|naitaji|nipate|niko na|nitataka)\b/.test(t);
}

function isPureGreeting(text) {
  const t = String(text || '').trim();
  if (!t) return false;
  if (wantsBooking(t) || asksForOpenTimes(t) || extractTime(t) || extractDate(t)) return false;
  return /^(hi+|hello|hey|yo|salaam|sasa|mambo|habari( yako)?|niaje|hujambo|good (morning|afternoon|evening))[\s!.]*$/i.test(t);
}

function wantsResetConversation(text) {
  const t = String(text || '').toLowerCase();
  if (/\b(start over|start again|start afresh|reset( the)? (chat|booking)?|new chat|clear (the )?(chat|booking)|forget (it|that)|never mind|nevermind|cancel (this|the booking|that)|stop (this|the booking)|something else|another service|different service|pick another service)\b/.test(t)) {
    return true;
  }
  return isPureGreeting(text);
}

function looksLikeCatalogueList(text) {
  return /\b(what|which|who|where|how|list|show|menu|offer|price|prices|services|do you (have|offer))\b/i.test(String(text || ''));
}

function looksLikeServicePick(text) {
  const raw = String(text || '').trim();
  if (!raw || looksLikeCatalogueList(raw)) return false;
  const words = raw.split(/\s+/).filter(Boolean);
  if (words.length > 8) return false;
  if (/\b(hi|hello|hey|thanks|thank|yes|yeah|yep|ok|okay|no|nope)\b/i.test(raw) && words.length <= 2) {
    return false;
  }
  return significantTokens(raw).length > 0;
}

function extractServiceHint(text) {
  let raw = String(text || '').trim();
  if (!raw) return null;
  raw = raw
    .replace(/^(please[,\s]+)+/i, '')
    .replace(/^(i\s+)?(just\s+)?(want|wanna|wanted|need|like|would like|'d like)\s+(to\s+)?(do|get|book|have)?\s*/i, '')
    .replace(/^(let'?s|lets|let us|let)\s+(do|get|book|have|go with)?\s*/i, '')
    .replace(/^(i'?ll|ill)\s+(take|do|get|go with)\s*/i, '')
    .replace(/^(go with|book me|get me)\s+/i, '')
    .replace(/[.?!]+$/g, '')
    .trim();
  return asNamedItem(raw);
}

const WEEKDAY_INDEX = {
  jumapili: 0, sunday: 0, sun: 0,
  jumatatu: 1, monday: 1, mon: 1,
  jumanne: 2, tuesday: 2, tues: 2, tue: 2,
  jumatano: 3, wednesday: 3, weds: 3, wed: 3,
  alhamisi: 4, thursday: 4, thurs: 4, thur: 4, thu: 4,
  ijumaa: 5, jumaa: 5, friday: 5, fri: 5,
  jumamosi: 6, saturday: 6, sat: 6,
};

const WEEKDAY_PATTERN = Object.keys(WEEKDAY_INDEX)
  .sort((a, b) => b.length - a.length)
  .join('|');

function parseWeekday(lower) {
  const match = String(lower || '').match(new RegExp(`\\b(${WEEKDAY_PATTERN})\\b`));
  if (!match) return null;
  return WEEKDAY_INDEX[match[1]];
}

function weekdayOfIso(isoDate) {
  const [year, month, day] = String(isoDate).split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function mondayOf(isoDate) {
  const fromMonday = (weekdayOfIso(isoDate) + 6) % 7;
  return addDays(isoDate, -fromMonday);
}

function dateOnWeekday(weekMondayIso, weekday) {
  return addDays(weekMondayIso, (weekday + 6) % 7);
}

function refersToSameDay(text) {
  return /\b((the|that)\s+)?same\s+day\b|\bthat\s+day\b|\bsame\s+date\b|\bthat\s+date\b|\bhiyo\s+siku\b|\bsiku\s+(hiyo|ile|yule)\b/i.test(String(text || ''));
}

function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function isoFromParts(year, month, day) {
  if (day < 1 || day > daysInMonth(year, month)) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function extractDayOfMonth(text) {
  const lower = String(text || '').toLowerCase();
  const toOrdinal = lower.match(/\bto(?:\s+the)?\s+(\d{1,2})(?:st|nd|rd|th)\b/);
  const ordinal = toOrdinal || lower.match(/\b(\d{1,2})(?:st|nd|rd|th)\b/);
  if (!ordinal) return null;
  const day = Number(ordinal[1]);
  return day >= 1 && day <= 31 ? day : null;
}

const MONTH_INDEX = {
  january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3,
  april: 4, apr: 4, may: 5, june: 6, jun: 6, july: 7, jul: 7,
  august: 8, aug: 8, september: 9, sept: 9, sep: 9,
  october: 10, oct: 10, november: 11, nov: 11, december: 12, dec: 12,
};

function extractNamedMonth(text) {
  const match = String(text || '').toLowerCase().match(new RegExp(`\\b(${Object.keys(MONTH_INDEX).sort((a, b) => b.length - a.length).join('|')})\\b`));
  return match ? MONTH_INDEX[match[1]] : null;
}

function dateFromDayOfMonth(day, now = new Date(), month = null) {
  const today = localIsoDate(now);
  const year = Number(today.slice(0, 4));
  const currentMonth = Number(today.slice(5, 7));
  if (month) {
    const thisYear = isoFromParts(year, month, day);
    if (thisYear && thisYear >= today) return thisYear;
    return isoFromParts(year + 1, month, day);
  }
  const thisMonth = isoFromParts(year, currentMonth, day);
  if (thisMonth && thisMonth >= today) return thisMonth;
  const nextMonth = currentMonth === 12 ? 1 : currentMonth + 1;
  const nextYear = currentMonth === 12 ? year + 1 : year;
  return isoFromParts(nextYear, nextMonth, day);
}

function asksForOpenTimes(text) {
  const t = String(text || '').toLowerCase();
  if (/\b(what|which|when|any)\b.{0,48}\b(time|times|slot|slots|hour|hours)\b/.test(t)
    && /\b(free|open|available|left)\b/.test(t)) {
    return true;
  }
  if (/\b(available|free)\s+times?\b/.test(t)) return true;
  if (/\b(when (are you|are they|is it) (free|open|available))\b/.test(t)) return true;
  return /\b(saa ngapi|muda gani|vipi saa|saa gani)\b/.test(t);
}

function wantsChangeSlot(text) {
  const t = String(text || '');
  if (/\b(change|switch|move|update|reschedule|badilisha)\b.{0,28}\b(date|day|time|slot|booking|appointment|hold|siku|saa)\b/i.test(t)) {
    return true;
  }
  if (/\b(date|day|time|siku)\b.{0,20}\b(change|to|kwa)\b/i.test(t)) return true;
  return /\bfrom\s+\d{1,2}(?:st|nd|rd|th)\s+to\s+\d{1,2}(?:st|nd|rd|th)\b/i.test(t);
}

function extractDate(text, now = new Date(), contextDate = null) {
  const iso = String(text || '').match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (iso) return iso[1];
  const lower = String(text || '').toLowerCase();
  const today = localIsoDate(now);
  if (/\b(today|leo)\b/.test(lower)) return today;
  if (/\b(day after tomorrow|kesho kutwa)\b/.test(lower)) return addDays(today, 2);
  if (/\b(tomorrow|kesho)\b/.test(lower)) return addDays(today, 1);
  if (refersToSameDay(lower) && contextDate) return contextDate;

  const dayOfMonth = extractDayOfMonth(lower);
  if (dayOfMonth) {
    return dateFromDayOfMonth(dayOfMonth, now, extractNamedMonth(lower));
  }

  const weekday = parseWeekday(lower);
  if (weekday == null) return null;

  const thisWeekDate = dateOnWeekday(mondayOf(today), weekday);
  const nextWeekDate = addDays(thisWeekDate, 7);
  if (/\b(this week|wiki hii)\b/.test(lower)) {
    return thisWeekDate >= today ? thisWeekDate : nextWeekDate;
  }
  if (/\b(next week|wiki ijayo)\b/.test(lower)) return nextWeekDate;

  const todayWeekday = weekdayOfIso(today);
  let delta = (weekday - todayWeekday + 7) % 7;
  if (new RegExp(`\\bnext\\s+(${WEEKDAY_PATTERN})\\b`).test(lower) && delta === 0) {
    delta = 7;
  }
  return addDays(today, delta);
}

function localIsoDate(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function addDays(isoDate, days) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + days));
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(next.getUTCDate()).padStart(2, '0')}`;
}

function extractTime(text) {
  const raw = String(text || '');
  const withMeridiem = raw.match(/\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)\b/i);
  const spoken = withMeridiem
    ? null
    : raw.match(/\b(\d{1,2})(?::(\d{2}))?\s*(?:o['’]?clock|(?:in the\s+)?(morning|afternoon|evening|night))\b/i);
  const withColon = (withMeridiem || spoken)
    ? null
    : raw.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  const military = (withMeridiem || spoken || withColon)
    ? null
    : raw.match(/\b([01]?\d|2[0-3])([0-5]\d)\s*hrs?\b/i);
  const aroundHour = (withMeridiem || spoken || withColon || military)
    ? null
    : raw.match(/\b(?:at\s+)?(?:around|about)\s+(\d{1,2})(?::(\d{2}))?\b/i);
  const match = withMeridiem || spoken || withColon || military || aroundHour;
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = match[2] ? Number(match[2]) : 0;
  const period = String(match[3] || '').toLowerCase().replace(/\./g, '');
  if (period === 'pm' || period === 'afternoon' || period === 'evening' || period === 'night') {
    if (hour < 12) hour += 12;
  }
  if ((period === 'am' || period === 'morning') && hour === 12) hour = 0;
  const oclock = spoken && /o['’]?clock/i.test(raw);
  if ((aroundHour || oclock) && !period && hour >= 1 && hour <= 7) hour += 12;
  if (hour > 23 || minute > 59) return null;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00`;
}

function fallbackUnderstand(userMessage) {
  const t = String(userMessage || '').toLowerCase();
  const phone = normalizePhone(userMessage) || null;
  const entities = {
    service: null,
    branch: null,
    date: extractDate(userMessage),
    time: extractTime(userMessage),
    staff: null,
    phone,
  };
  if (phone && !/[a-z]/i.test(String(userMessage || '').replace(/[\d+\s()-]/g, ''))) {
    return {
      intent: 'unknown',
      confidence: 0.9,
      entities,
      requested_action: null,
      clarify: null,
    };
  }
  if (wantsHumanHandoff(userMessage)) {
    return {
      intent: 'human_handoff',
      confidence: 0.9,
      entities,
      requested_action: 'request_human_handoff',
      clarify: null,
    };
  }
  if (/\b(my order|order status|where'?s my (order|package)|where is my (order|package)|track(ing)? (my )?(order|package)|delivery status)\b/.test(t)) {
    return {
      intent: 'order_information',
      confidence: 0.8,
      entities,
      requested_action: 'get_order_status',
      clarify: null,
    };
  }
  const productish = /\b(product|products|shop|buy|retail|stock|inventory|sku|sell|shampoo|conditioner|serum|lotion|cream|oil|bottle|item)\b/.test(t);
  const serviceish = /\b(haircut|massage|braid|nail|facial|manicure|pedicure|appointment)\b/.test(t);
  if (productish && !serviceish) {
    return {
      intent: 'product_information',
      confidence: 0.7,
      entities: { ...entities, product: asString(userMessage) },
      requested_action: 'search_products',
      clarify: null,
    };
  }
  if (/\b(branch|location|where|address|hour|open)\b/.test(t)) {
    return {
      intent: 'business_information',
      confidence: 0.7,
      entities,
      requested_action: 'get_branch_information',
      clarify: null,
    };
  }
  if (wantsChangeSlot(userMessage)) {
    return {
      intent: 'booking_change',
      confidence: 0.8,
      entities,
      requested_action: 'check_service_availability',
      clarify: null,
    };
  }
  if (wantsBooking(userMessage)) {
    return {
      intent: 'service_booking',
      confidence: 0.7,
      entities: { ...entities, service: extractServiceHint(userMessage) },
      requested_action: 'search_services',
      clarify: null,
    };
  }
  if (/\b(service|services|price|prices|how much|haircut|massage|braid|nail|hair|list|mnatoa|menu)\b/.test(t) && looksLikeCatalogueList(userMessage)) {
    return {
      intent: extractServiceHint(userMessage) ? 'service_booking' : 'service_information',
      confidence: 0.75,
      entities: { ...entities, service: extractServiceHint(userMessage) },
      requested_action: 'search_services',
      clarify: null,
    };
  }
  if (looksLikeServicePick(userMessage)) {
    return {
      intent: 'service_booking',
      confidence: 0.65,
      entities: { ...entities, service: extractServiceHint(userMessage) || asNamedItem(userMessage) },
      requested_action: 'search_services',
      clarify: null,
    };
  }
  if (/\b(hi|hello|hey|good morning|good afternoon|niaje|habari|hujambo|mambo|sasa)\b/.test(t)) {
    return {
      intent: 'greeting',
      confidence: 0.8,
      entities,
      requested_action: 'search_services',
      clarify: null,
    };
  }
  return {
    intent: 'unknown',
    confidence: 0.35,
    entities,
    requested_action: 'search_services',
    clarify: 'I can look up live services, branches, and times. What would you like to book?',
  };
}

function sanitizeUnderstanding(raw, allowedTools = AI_FIRST_TOOLS) {
  const allowed = new Set(allowedTools);
  const source = raw && typeof raw === 'object' ? raw : {};
  const entitiesIn = source.entities && typeof source.entities === 'object' ? source.entities : {};
  let action = asString(source.requested_action);
  if (action && !allowed.has(action)) action = null;

  const intent = INTENTS.has(source.intent) ? source.intent : 'unknown';
  return {
    intent,
    confidence: clampConfidence(source.confidence),
    entities: {
      service: asNamedItem(entitiesIn.service),
      branch: asString(entitiesIn.branch),
      date: coerceFromEntityDate(entitiesIn.date),
      time: coerceClockTime(entitiesIn.time) || coerceClockTime(entitiesIn.time_preference),
      staff: asString(entitiesIn.staff),
      phone: normalizePhone(entitiesIn.phone) || asString(entitiesIn.phone),
      product: asNamedItem(entitiesIn.product),
      quantity: coerceQuantity(entitiesIn.quantity),
    },
    requested_action: action,
    clarify: asString(source.clarify),
  };
}

function coerceClockTime(value) {
  if (!value) return null;
  const text = String(value).trim();
  if (/morning|afternoon|evening|night|later/i.test(text) && !extractTime(text)) return null;
  if (/^\d{2}:\d{2}(:\d{2})?$/.test(text)) {
    const [h, m, s] = text.split(':');
    return `${h}:${m}:${s || '00'}`;
  }
  return extractTime(text);
}

function coerceFromEntityDate(value) {
  if (!value) return null;
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  return extractDate(text);
}

function coerceQuantity(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 99) return null;
  return n;
}

function wantsReplaceHold(text) {
  const t = String(text || '');
  if (wantsChangeSlot(t)) return true;
  if (/\b(clear|cancel|release|drop|forget)\b.{0,24}\bhold\b|\bhold\b.{0,24}\b(clear|cancel|release)\b/i.test(t)) {
    return true;
  }
  if (/^\s*(ok(?:ay)?\s+)?(clear|cancel|release)(\s+(it|the hold|previous hold))?\s*$/i.test(t)) {
    return true;
  }
  return /\banother time\b|\bdifferent time\b|\bnew time\b/i.test(t);
}

function customerConfirmsHold(text) {
  if (wantsReplaceHold(text)) return false;
  return /\b(yes|yeah|yep|yup|ok|okay|sure|proceed|please reserve|reserve it|hold it|go ahead|book it|ndio|ndiyo|sawa|poa|eeh|fiti|weka)\b/i.test(String(text || ''));
}

module.exports = {
  fallbackUnderstand,
  sanitizeUnderstanding,
  refersToSameDay,
  extractDate,
  extractTime,
  coerceClockTime,
  customerConfirmsHold,
  wantsReplaceHold,
  wantsChangeSlot,
  asksForOpenTimes,
  wantsBooking,
  extractServiceHint,
  looksLikeServicePick,
  looksLikeCatalogueList,
  isPureGreeting,
  wantsResetConversation,
};
