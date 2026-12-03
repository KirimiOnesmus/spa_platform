const WEEKDAYS = [
  { key: 'mon', label: 'Monday' },
  { key: 'tue', label: 'Tuesday' },
  { key: 'wed', label: 'Wednesday' },
  { key: 'thu', label: 'Thursday' },
  { key: 'fri', label: 'Friday' },
  { key: 'sat', label: 'Saturday' },
  { key: 'sun', label: 'Sunday' },
]

function defaultDay(key) {
  return key === 'sun'
    ? { open: '08:00', close: '19:30', closed: false }
    : { open: '06:00', close: '21:30', closed: false }
}

export function defaultOpeningHours() {
  return {
    ...Object.fromEntries(WEEKDAYS.map((day) => [day.key, defaultDay(day.key)])),
    holidayCountry: 'KE',
  }
}

export function parseOpeningHours(raw) {
  let source = raw
  if (typeof raw === 'string' && raw.trim()) {
    try { source = JSON.parse(raw) } catch { source = null }
  }
  const base = defaultOpeningHours()
  if (!source || typeof source !== 'object') return base
  if (typeof source.holidayCountry === 'string' && /^[A-Z]{2}$/.test(source.holidayCountry)) {
    base.holidayCountry = source.holidayCountry
  }
  for (const day of WEEKDAYS) {
    const row = source[day.key]
    if (!row || typeof row !== 'object') continue
    base[day.key] = {
      open: String(row.open || defaultDay(day.key).open).slice(0, 5),
      close: String(row.close || defaultDay(day.key).close).slice(0, 5),
      closed: Boolean(row.closed),
    }
  }
  return base
}
