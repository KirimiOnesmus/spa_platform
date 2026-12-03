'use strict';

const Holidays = require('date-holidays');

const calendars = new Map();
const holidayDatesByYear = new Map();

function isPublicHoliday(date, country = 'KE', timezone = 'Africa/Nairobi') {
  const day = String(date || '').slice(0, 10);
  const year = Number(day.slice(0, 4));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isInteger(year)) return false;

  const normalizedCountry = String(country || 'KE').toUpperCase();
  const normalizedTimezone = String(timezone || 'Africa/Nairobi');
  const key = `${normalizedCountry}:${normalizedTimezone}`;
  let calendar = calendars.get(key);
  if (!calendar) {
    try {
      calendar = new Holidays(normalizedCountry, { timezone: normalizedTimezone, types: ['public'] });
      calendars.set(key, calendar);
    } catch {
      return false;
    }
  }

  const yearKey = `${key}:${year}`;
  let dates = holidayDatesByYear.get(yearKey);
  if (!dates) {
    try {
      dates = new Set(calendar.getHolidays(year)
        .filter((holiday) => holiday.type === 'public')
        .map((holiday) => String(holiday.date).slice(0, 10)));
    } catch {
      return false;
    }
    holidayDatesByYear.set(yearKey, dates);
  }
  return dates.has(day);
}

module.exports = { isPublicHoliday };
