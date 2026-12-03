import { parseOpeningHours } from '../../lib/openingHours'
import { Select } from './FormField'

const WEEKDAYS = [
  { key: 'mon', label: 'Monday' },
  { key: 'tue', label: 'Tuesday' },
  { key: 'wed', label: 'Wednesday' },
  { key: 'thu', label: 'Thursday' },
  { key: 'fri', label: 'Friday' },
  { key: 'sat', label: 'Saturday' },
  { key: 'sun', label: 'Sunday' },
]

export function OpeningHoursEditor({ value, onChange }) {
  const hours = parseOpeningHours(value)

  function patch(key, next) {
    onChange({ ...hours, [key]: { ...hours[key], ...next } })
  }

  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-[12rem_1fr] sm:items-center">
        <label className="text-xs text-slate-400" htmlFor="holiday-country">Public holiday calendar</label>
        <Select
          id="holiday-country"
          value={hours.holidayCountry}
          onChange={(event) => onChange({ ...hours, holidayCountry: event.target.value })}
        >
          <option value="KE">Kenya</option>
          <option value="UG">Uganda</option>
          <option value="TZ">Tanzania</option>
          <option value="RW">Rwanda</option>
          <option value="ZA">South Africa</option>
          <option value="GB">United Kingdom</option>
          <option value="US">United States</option>
          <option value="CA">Canada</option>
        </Select>
      </div>
      <p className="text-xs text-slate-500">Public holidays follow Sunday’s opening hours. Bookings begin 30 minutes after opening.</p>
      {WEEKDAYS.map((day) => {
        const row = hours[day.key]
        return (
          <div key={day.key} className="grid grid-cols-[6.5rem_1fr_1fr_auto] gap-2 items-center">
            <span className="text-xs text-slate-400">{day.label}</span>
            <input
              type="time"
              disabled={row.closed}
              value={row.open}
              onChange={(e) => patch(day.key, { open: e.target.value })}
              className="px-2 py-1.5 rounded-lg bg-slate-900/60 border border-slate-700 text-slate-200 text-sm disabled:opacity-40"
            />
            <input
              type="time"
              disabled={row.closed}
              value={row.close}
              onChange={(e) => patch(day.key, { close: e.target.value })}
              className="px-2 py-1.5 rounded-lg bg-slate-900/60 border border-slate-700 text-slate-200 text-sm disabled:opacity-40"
            />
            <label className="flex items-center gap-1.5 text-xs text-slate-400 whitespace-nowrap">
              <input
                type="checkbox"
                checked={row.closed}
                onChange={(e) => patch(day.key, { closed: e.target.checked })}
              />
              Closed
            </label>
          </div>
        )
      })}
    </div>
  )
}
