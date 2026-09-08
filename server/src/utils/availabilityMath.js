'use strict';

function normalizeTime(timeStr) {
  if (timeStr instanceof Date) {
    return `${String(timeStr.getUTCHours()).padStart(2, '0')}:${String(timeStr.getUTCMinutes()).padStart(2, '0')}:${String(timeStr.getUTCSeconds()).padStart(2, '0')}`;
  }
  const parts = String(timeStr || '00:00:00').split(':');
  const h = Number(parts[0] || 0);
  const m = Number(parts[1] || 0);
  const s = Number(parts[2] || 0);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function timeToMinutes(timeStr) {
  const [h, m] = normalizeTime(timeStr).split(':').map(Number);
  return h * 60 + m;
}

function addMinutes(timeStr, minutes) {
  const total = timeToMinutes(timeStr) + Number(minutes || 0);
  const nh = Math.floor(total / 60);
  const nm = ((total % 60) + 60) % 60;
  return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}:00`;
}

function minutesToTime(total) {
  const safe = Math.max(0, Number(total) || 0);
  const nh = Math.floor(safe / 60);
  const nm = safe % 60;
  return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}:00`;
}

function rangesOverlap(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd;
}

function weekdayFromDate(dateStr) {
  if (dateStr instanceof Date) return dateStr.getUTCDay();
  const [y, m, d] = String(dateStr).slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function slotMinutes(time, durationMinutes) {
  const startMin = timeToMinutes(time);
  return { startMin, endMin: startMin + Number(durationMinutes || 0) };
}

function isCoveredBySchedule(rows, weekday, startMin, endMin) {
  const forDay = (rows || []).filter((row) => Number(row.weekday) === weekday && row.status === 'active');
  if (!forDay.length) return false;
  return forDay.some((row) => {
    const from = timeToMinutes(row.start_time);
    const to = timeToMinutes(row.end_time);
    return startMin >= from && endMin <= to;
  });
}

function overlapsTimeOff(rows, slotStart, slotEnd) {
  return (rows || []).some((row) => {
    if (row.status && row.status !== 'active') return false;
    const from = new Date(row.starts_at).getTime();
    const to = new Date(row.ends_at).getTime();
    return slotStart.getTime() < to && from < slotEnd.getTime();
  });
}

function addDaysIso(isoDate, days) {
  const [year, month, day] = String(isoDate).slice(0, 10).split('-').map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + Number(days || 0)));
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(next.getUTCDate()).padStart(2, '0')}`;
}

function slotDateTime(date, time) {
  const day = date instanceof Date ? date.toISOString().slice(0, 10) : String(date).slice(0, 10);
  return new Date(`${day}T${normalizeTime(time)}`);
}

module.exports = {
  normalizeTime,
  timeToMinutes,
  minutesToTime,
  addMinutes,
  rangesOverlap,
  weekdayFromDate,
  slotMinutes,
  isCoveredBySchedule,
  overlapsTimeOff,
  slotDateTime,
  addDaysIso,
};
