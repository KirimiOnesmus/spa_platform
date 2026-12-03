'use strict';

const WEEKDAYS = [
  { key: 'mon', label: 'Monday' },
  { key: 'tue', label: 'Tuesday' },
  { key: 'wed', label: 'Wednesday' },
  { key: 'thu', label: 'Thursday' },
  { key: 'fri', label: 'Friday' },
  { key: 'sat', label: 'Saturday' },
  { key: 'sun', label: 'Sunday' },
];

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function defaultDay(key) {
  return key === 'sun'
    ? { open: '08:00', close: '19:30', closed: false }
    : { open: '06:00', close: '21:30', closed: false };
}

function defaultOpeningHours() {
  return {
    ...Object.fromEntries(WEEKDAYS.map((day) => [day.key, defaultDay(day.key)])),
    holidayCountry: 'KE',
  };
}

function parseTime(value, fallback) {
  const raw = String(value || '').slice(0, 5);
  return TIME.test(raw) ? raw : fallback;
}

function normalizeDay(input, key) {
  const src = input && typeof input === 'object' ? input : {};
  const fallback = defaultDay(key);
  const closed = Boolean(src.closed);
  return {
    open: parseTime(src.open, fallback.open),
    close: parseTime(src.close, fallback.close),
    closed,
  };
}

function parseOpeningHours(raw) {
  let source = raw;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      source = JSON.parse(raw);
    } catch {
      source = null;
    }
  }
  const base = defaultOpeningHours();
  if (!source || typeof source !== 'object') return base;
  if (typeof source.holidayCountry === 'string' && /^[A-Z]{2}$/.test(source.holidayCountry)) {
    base.holidayCountry = source.holidayCountry;
  }
  for (const day of WEEKDAYS) {
    if (source[day.key] !== undefined) base[day.key] = normalizeDay(source[day.key], day.key);
  }
  return base;
}

function stringifyOpeningHours(raw) {
  return JSON.stringify(parseOpeningHours(raw));
}

function formatClock(value) {
  const raw = String(value || '').slice(0, 5);
  const [hourStr, minuteStr] = raw.split(':');
  const hour = Number(hourStr);
  const minute = Number(minuteStr);
  if (!Number.isFinite(hour)) return raw || '';
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const display = ((hour + 11) % 12) + 1;
  return `${display}:${String(Number.isFinite(minute) ? minute : 0).padStart(2, '0')} ${suffix}`;
}

function formatOpeningHoursLabel(raw) {
  const hours = parseOpeningHours(raw);
  const openDays = WEEKDAYS.filter((day) => !hours[day.key].closed);
  if (!openDays.length) return 'Hours on request';
  const signature = (day) => `${hours[day.key].open}-${hours[day.key].close}`;
  const first = signature(openDays[0]);
  const same = openDays.every((day) => signature(day) === first);
  if (same && openDays.length === 7) {
    const sample = hours[openDays[0].key];
    return `Mon – Sun: ${formatClock(sample.open)} – ${formatClock(sample.close)}`;
  }
  return WEEKDAYS.map((day) => {
    const row = hours[day.key];
    if (row.closed) return `${day.label.slice(0, 3)} closed`;
    return `${day.label.slice(0, 3)} ${formatClock(row.open)} – ${formatClock(row.close)}`;
  }).join(' · ');
}

module.exports = {
  WEEKDAYS,
  defaultOpeningHours,
  parseOpeningHours,
  stringifyOpeningHours,
  formatOpeningHoursLabel,
};
