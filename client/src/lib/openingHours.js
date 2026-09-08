const WEEKDAYS = [
  { key: 'mon', label: 'Monday' },
  { key: 'tue', label: 'Tuesday' },
  { key: 'wed', label: 'Wednesday' },
  { key: 'thu', label: 'Thursday' },
  { key: 'fri', label: 'Friday' },
  { key: 'sat', label: 'Saturday' },
  { key: 'sun', label: 'Sunday' },
]

function defaultDay() {
  return { open: '08:00', close: '20:00', closed: false }
}

export function defaultOpeningHours() {
  return Object.fromEntries(WEEKDAYS.map((day) => [day.key, defaultDay()]))
}

export function parseOpeningHours(raw) {
  let source = raw
  if (typeof raw === 'string' && raw.trim()) {
    try { source = JSON.parse(raw) } catch { source = null }
  }
  const base = defaultOpeningHours()
  if (!source || typeof source !== 'object') return base
  for (const day of WEEKDAYS) {
    const row = source[day.key]
    if (!row || typeof row !== 'object') continue
    base[day.key] = {
      open: String(row.open || '08:00').slice(0, 5),
      close: String(row.close || '20:00').slice(0, 5),
      closed: Boolean(row.closed),
    }
  }
  return base
}
