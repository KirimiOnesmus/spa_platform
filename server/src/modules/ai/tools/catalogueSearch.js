'use strict';

const STOP = new Set([
  'a', 'an', 'the', 'for', 'me', 'my', 'i', 'im', 'you', 'your', 'yours', 'we', 'us',
  'list', 'show', 'tell', 'give', 'want', 'like', 'please', 'what', 'which', 'who', 'how',
  'do', 'does', 'did', 'have', 'has', 'had', 'are', 'is', 'be', 'can', 'could', 'would',
  'offer', 'offered', 'offering', 'offerings', 'available', 'all', 'those', 'them',
  'this', 'that', 'service', 'services', 'product', 'products', 'price', 'prices',
  'much', 'cost', 'book', 'booking', 'appointment', 'schedule', 'need', 'looking',
  'look', 'from', 'salon', 'spa', 'shop', 'menu', 'catalog', 'catalogue', 'ones',
  'some', 'any', 'live', 'public', 'listed', 'currently', 'provide', 'provides',
  'provided', 'got', 'there', 'here',
  'unaeza', 'unaweza', 'naeza', 'naweza', 'ninaweza', 'tunaweza', 'nataka', 'ninataka',
  'nahitaji', 'naitaji', 'tafadhali', 'nisaidie', 'nifanyie', 'nipangie', 'bookisha',
  'weka', 'panga', 'pata', 'nipate', 'sawa', 'ndio', 'ndiyo', 'poa', 'sasa', 'basi',
  'hiyo', 'hii', 'ile', 'kitu', 'wewe', 'mimi', 'yeye', 'niaje', 'vipi', 'aje', 'karibu',
  'asante', 'pesa', 'kiasi', 'bei', 'leo', 'kesho', 'sloti',
  'mkona', 'gani', 'nini', 'una', 'toa',
]);

function normalizeHay(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function significantTokens(raw) {
  return normalizeHay(raw)
    .split(' ')
    .filter((token) => token.length > 2 && !STOP.has(token));
}

function containsPhrase(hay, phrase) {
  if (!hay || !phrase) return false;
  if (hay === phrase) return true;
  return ` ${hay} `.includes(` ${phrase} `);
}

function pickNamedRow(rows, text, fieldNames = ['name']) {
  const list = Array.isArray(rows) ? rows : [];
  const hay = normalizeHay(text);
  if (!hay || !list.length) return null;

  const contained = [];
  for (const row of list) {
    for (const field of fieldNames) {
      const label = normalizeHay(row[field]);
      if (!label || label.length < 3) continue;
      if (containsPhrase(hay, label) || containsPhrase(label, hay)) {
        contained.push({ row, len: label.length });
        break;
      }
    }
  }
  if (contained.length) {
    contained.sort((a, b) => b.len - a.len);
    return contained[0].row;
  }

  const queryTokens = significantTokens(text);
  if (queryTokens.length) {
    const prefixHits = [];
    for (const row of list) {
      const labelTokens = significantTokens(fieldNames.map((field) => row[field]).join(' '));
      if (!labelTokens.length) continue;
      const hit = queryTokens.every((query) => (
        labelTokens.some((label) => label === query || (query.length >= 3 && label.startsWith(query)))
      ));
      if (hit) prefixHits.push(row);
    }
    if (prefixHits.length === 1) return prefixHits[0];
  }

  let best = null;
  let bestHits = 0;
  for (const row of list) {
    const labelTokens = significantTokens(fieldNames.map((field) => row[field]).join(' '));
    if (!labelTokens.length) continue;
    const hits = labelTokens.filter((token) => hay.includes(token)).length;
    const needed = Math.min(2, labelTokens.length);
    if (hits >= needed && hits > bestHits) {
      best = row;
      bestHits = hits;
    }
  }
  return best;
}

function matchCatalogue(rows, query, fieldNames) {
  const list = Array.isArray(rows) ? rows : [];
  const named = pickNamedRow(list, query, fieldNames);
  const tokens = significantTokens(query);
  if (!tokens.length) return named ? [named] : list;
  const scored = list.map((row) => {
    const hay = fieldNames.map((field) => String(row[field] || '')).join(' ').toLowerCase();
    const hits = tokens.filter((token) => hay.includes(token)).length;
    return { row, hits };
  }).filter((item) => item.hits > 0);
  scored.sort((a, b) => b.hits - a.hits);
  const ranked = scored.map((item) => item.row);
  if (named && !ranked.includes(named)) return [named, ...ranked];
  if (named) return [named, ...ranked.filter((row) => row !== named)];
  return ranked.length ? ranked : list;
}

module.exports = { significantTokens, matchCatalogue, pickNamedRow, normalizeHay };
