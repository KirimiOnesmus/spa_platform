import { addDaysIso } from './owner'

export function buildDailyCountSeries({ rows = [], startDate, days = 7, dateAccessor, valueAccessor = () => 1 }) {
  const counts = new Map()
  for (const row of rows) {
    const raw = String(dateAccessor(row) || '')
    const date = /^\d{4}-\d{2}-\d{2}$/.test(raw)
      ? raw
      : raw
        ? new Date(raw).toLocaleDateString('en-CA', { timeZone: 'Africa/Nairobi' })
        : ''
    if (date) counts.set(date, (counts.get(date) || 0) + Number(valueAccessor(row) || 0))
  }
  return Array.from({ length: days }, (_, index) => {
    const date = addDaysIso(startDate, index)
    const label = new Date(`${date}T12:00:00+03:00`).toLocaleDateString('en-KE', {
      weekday: 'short', day: 'numeric', timeZone: 'Africa/Nairobi',
    })
    return { label, value: counts.get(date) || 0 }
  })
}

export function buildMonthlyValueSeries(rows = [], today, count = 6, valueKey = 'revenue') {
  const [year, month] = String(today).slice(0, 7).split('-').map(Number)
  const values = new Map(rows.map((row) => [String(row.period || '').slice(0, 7), Number(row[valueKey] || 0)]))
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(year, month - count + index, 1))
    const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
    const label = date.toLocaleDateString('en-KE', { month: 'short', year: '2-digit', timeZone: 'UTC' })
    return { label, value: values.get(key) || 0 }
  })
}
