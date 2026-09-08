'use strict';

const { pickNamedRow } = require('./tools/catalogueSearch');
const { looksLikeCatalogueList, looksLikeServicePick, wantsResetConversation } = require('./fallbackUnderstand');

function snapshotServices(rows) {
  return (Array.isArray(rows) ? rows : [])
    .slice(0, 12)
    .map((row) => ({
      service_id: row.service_id || row.serviceId || null,
      name: String(row.name || '').trim(),
    }))
    .filter((row) => row.name);
}

function servicesFromToolResults(toolResults) {
  const hits = (toolResults || []).filter((item) => (
    item?.name === 'search_services' && Array.isArray(item.result?.data)
  ));
  if (!hits.length) return [];
  return snapshotServices(hits[hits.length - 1].result.data);
}

function parseOfferedFromText(text) {
  const raw = String(text || '');
  const match = raw.match(/we offer:\s*([^\n]+)/i)
    || raw.match(/which service would you like\?\s*([^\n]+)/i);
  if (!match) return [];
  return match[1]
    .split(';')
    .map((part) => part
      .replace(/\s*\([^)]*KES[^)]*\)/gi, '')
      .replace(/\s*\(KES[^)]*\)/gi, '')
      .replace(/\.\s+I can look up.*$/i, '')
      .replace(/[.?!]\s*$/, '')
      .trim())
    .filter((name) => name && !/^what would you like/i.test(name));
}

function offeredFromHistory(history = []) {
  for (const turn of [...history].reverse()) {
    const sender = turn.sender || turn.sender_type;
    if (sender === 'customer') continue;
    const names = parseOfferedFromText(turn.body);
    if (names.length) return names.map((name) => ({ service_id: null, name }));
  }
  return [];
}

function ordinalPick(text, offered) {
  const list = Array.isArray(offered) ? offered : [];
  if (!list.length) return null;
  const t = String(text || '').toLowerCase();
  const map = [
    { re: /\b(first|1st|number\s*1|#1)\b/, index: 0 },
    { re: /\b(second|2nd|number\s*2|#2)\b/, index: 1 },
    { re: /\b(third|3rd|number\s*3|#3)\b/, index: 2 },
    { re: /\b(fourth|4th|number\s*4|#4)\b/, index: 3 },
  ];
  for (const item of map) {
    if (item.re.test(t) && list[item.index]) return list[item.index];
  }
  if (/\b(that one|this one|the same|same one)\b/.test(t) && list.length === 1) {
    return list[0];
  }
  return null;
}

function pickFromOffered(text, offered) {
  const list = Array.isArray(offered) ? offered : [];
  if (!list.length || !String(text || '').trim()) return null;
  return ordinalPick(text, list) || pickNamedRow(list, text, ['name']);
}

function mentionedInHistory(history, offered) {
  const list = Array.isArray(offered) ? offered : [];
  if (!list.length) return null;
  for (const turn of [...(history || [])].reverse()) {
    const sender = turn.sender || turn.sender_type;
    if (sender !== 'customer') continue;
    const hit = pickFromOffered(turn.body, list);
    if (hit) return hit;
  }
  return null;
}

function resolveOfferedList(context, history) {
  if (Array.isArray(context?.offeredServices) && context.offeredServices.length) {
    return context.offeredServices;
  }
  return offeredFromHistory(history);
}

function resolveHighlightedService({ userMessage, understanding, context, history = [] }) {
  const offered = resolveOfferedList(context, history);
  const hint = understanding?.entities?.service || userMessage;
  const direct = pickFromOffered(hint, offered) || pickFromOffered(userMessage, offered);
  if (direct) return direct;
  if (wantsResetConversation(userMessage) || looksLikeCatalogueList(userMessage)) return null;
  if (looksLikeServicePick(userMessage)) return null;
  return mentionedInHistory(history, offered) || null;
}

function withOfferedServices(context, toolResults) {
  const offered = servicesFromToolResults(toolResults);
  if (!offered.length) return context;
  return { ...context, offeredServices: offered };
}

module.exports = {
  snapshotServices,
  servicesFromToolResults,
  parseOfferedFromText,
  offeredFromHistory,
  pickFromOffered,
  resolveHighlightedService,
  withOfferedServices,
  resolveOfferedList,
};
