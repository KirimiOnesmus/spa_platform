import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  RiCalendarLine,
  RiMapPinLine,
  RiRefreshLine,
  RiTimeLine,
} from 'react-icons/ri'
import StatusBadge from '../../components/ui/StatusBadge'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { appointmentsApi } from '../../lib/api'
import { addDaysIso, formatDate, formatClock, todayIso, unwrapList } from '../../lib/owner'
import ClockCard from '../../components/ops/ClockCard'

const RANGE_OPTIONS = [
  { id: 'today', label: 'Today' },
  { id: 'tomorrow', label: 'Tomorrow' },
  { id: 'week', label: 'Next 7 days' },
]

export default function SchedulePage() {
  const navigate = useNavigate()
  const [range, setRange] = useState('today')
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(null)

  const query = useMemo(() => {
    const today = todayIso()
    if (range === 'tomorrow') return { date: addDaysIso(today, 1) }
    if (range === 'week') return { from: today, to: addDaysIso(today, 6) }
    return { date: today }
  }, [range])

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true)
    else setLoading(true)
    try {
      const result = await appointmentsApi.list({ ...query, limit: 100 })
      setRows(unwrapList(result).sort((left, right) => {
        const byDate = String(left.scheduled_date || '').localeCompare(String(right.scheduled_date || ''))
        return byDate || String(left.scheduled_time || '').localeCompare(String(right.scheduled_time || ''))
      }))
      setError(null)
    } catch (loadError) {
      setError(loadError.message || 'Could not load schedule')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [query])

  useEffect(() => { load() }, [load])

  const completed = rows.filter((row) => row.status === 'completed').length
  const remaining = rows.filter((row) => !['completed', 'cancelled', 'no_show'].includes(row.status)).length
  const rangeDescription = range === 'today'
    ? `Today's appointments · ${formatDate(todayIso())}`
    : range === 'tomorrow'
      ? `Tomorrow · ${formatDate(addDaysIso(todayIso(), 1))}`
      : `${formatDate(query.from)} – ${formatDate(query.to)}`

  return (
    <div className="staff-page staff-schedule-page">
      <PageHeader
        title="My schedule"
        lede="Your assigned appointments, arranged by start time."
        actions={<Button variant="secondary" icon={RiRefreshLine} loading={refreshing} onClick={() => load(true)}>Refresh</Button>}
      />

      <div className="staff-schedule-toolbar">
        <div className="staff-range-tabs" role="group" aria-label="Choose schedule range">
          {RANGE_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={range === option.id}
              className={`staff-range-button${range === option.id ? ' is-selected' : ''}`}
              onClick={() => setRange(option.id)}
            >
              {option.label}
            </button>
          ))}
        </div>
        <p className="staff-range-description"><RiCalendarLine aria-hidden="true" />{rangeDescription}</p>
      </div>

      <section className="staff-schedule-metrics" aria-label="Schedule summary">
        <article className="dashboard-card staff-schedule-metric"><span>Booked</span><strong className="tabular-nums">{rows.length}</strong></article>
        <article className="dashboard-card staff-schedule-metric"><span>Completed</span><strong className="tabular-nums">{completed}</strong></article>
        <article className="dashboard-card staff-schedule-metric"><span>Remaining</span><strong className="tabular-nums">{remaining}</strong></article>
      </section>

      <div className="staff-schedule-content">
        <section className="staff-appointments-list" aria-label="Appointments">
          {error ? <ErrorState message={error} action={<Button size="sm" variant="secondary" icon={RiRefreshLine} onClick={() => load(true)}>Try again</Button>} /> : null}
          {loading ? <LoadingState label="Loading schedule…" /> : rows.length ? rows.map((row) => (
            <button
              key={row.appointment_id}
              type="button"
              className="staff-appointment-card"
              onClick={() => navigate(`/staff/appointments/${row.appointment_id}`)}
            >
              <span className="staff-appointment-time">
                <RiTimeLine aria-hidden="true" />
                <strong className="tabular-nums">{formatClock(row.scheduled_time)}</strong>
                {row.duration_minutes ? <small>{row.duration_minutes} min</small> : null}
              </span>
              <span className="staff-appointment-info">
                <strong>{row.customer_name || 'Customer'}</strong>
                <span>{row.service_name || 'Service'}</span>
                {row.branch_name ? <small><RiMapPinLine aria-hidden="true" />{row.branch_name}</small> : null}
              </span>
              <StatusBadge status={row.status} />
            </button>
          )) : (
            <div className="staff-schedule-empty">
              <RiCalendarLine aria-hidden="true" />
              <strong>No appointments in this range</strong>
              <span>When a booking is assigned to you, it will appear here.</span>
            </div>
          )}
        </section>
        <aside className="staff-clock-column" aria-label="Shift time tracking"><ClockCard /></aside>
      </div>
    </div>
  )
}
