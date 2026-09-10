import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import StatusBadge from '../../components/ui/StatusBadge'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { appointmentsApi } from '../../lib/api'
import { formatClock, unwrapList } from '../../lib/owner'
import ClockCard from '../../components/ops/ClockCard'

function isoDate(d) {
  return d.toISOString().slice(0, 10)
}

function addDays(base, count) {
  const d = new Date(base)
  d.setDate(d.getDate() + count)
  return d
}

export default function SchedulePage() {
  const navigate = useNavigate()
  const [range, setRange] = useState('today')
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const window = useMemo(() => {
    const today = new Date()
    if (range === 'tomorrow') {
      const day = isoDate(addDays(today, 1))
      return { date: day }
    }
    if (range === 'week') {
      return { from: isoDate(today), to: isoDate(addDays(today, 6)) }
    }
    return { date: isoDate(today) }
  }, [range])

  const load = useCallback(async () => {
    try {
      const list = await appointmentsApi.list({ ...window, limit: 100 })
      setRows(unwrapList(list))
      setError(null)
    } catch (err) {
      setError(err.message || 'Could not load schedule')
    } finally {
      setLoading(false)
    }
  }, [window])

  useEffect(() => { load() }, [load])

  const completed = rows.filter((r) => r.status === 'completed').length
  const remaining = rows.filter((r) => !['completed', 'cancelled', 'no_show'].includes(r.status)).length

  return (
    <div className="space-y-5">
      <PageHeader
        title="My schedule"
        lede="Today's work, tomorrow, or the rest of the week."
      />
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Schedule range">
        {[
          { id: 'today', label: 'Today' },
          { id: 'tomorrow', label: 'Tomorrow' },
          { id: 'week', label: 'This week' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={range === tab.id}
            onClick={() => setRange(tab.id)}
            className={`min-h-11 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${range === tab.id ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-slate-200'}`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-3">
        <article className="dashboard-card p-4"><p className="text-xs text-slate-500">Booked</p><p className="stat-value mt-1">{rows.length}</p></article>
        <article className="dashboard-card p-4"><p className="text-xs text-slate-500">Completed</p><p className="stat-value mt-1">{completed}</p></article>
        <article className="dashboard-card p-4"><p className="text-xs text-slate-500">Remaining</p><p className="stat-value mt-1">{remaining}</p></article>
      </div>
      <ClockCard />
      {error && <ErrorState message={error} />}
      {loading ? <LoadingState label="Loading schedule…" /> : (
        <div className="space-y-3">
          {rows.length === 0 && <p className="text-sm text-slate-500">No appointments in this range.</p>}
          {rows.map((row) => (
            <article key={row.appointment_id} className="rounded-2xl border border-slate-800 bg-slate-900 px-5 py-4">
              <p className="text-sm font-semibold text-white">{formatClock(row.scheduled_time)}</p>
              <p className="mt-1 text-sm text-slate-200">{row.customer_name}</p>
              <p className="text-sm text-slate-500">{row.service_name}</p>
              <p className="mt-1 text-xs text-slate-500">
                {formatClock(row.scheduled_time)}
                {row.duration_minutes ? ` – ${row.duration_minutes} min` : ''}
                {row.branch_name ? ` · ${row.branch_name}` : ''}
              </p>
              <div className="mt-3 flex items-center justify-between">
                <StatusBadge status={row.status} />
                <Button size="sm" variant="secondary" onClick={() => navigate(`/staff/appointments/${row.appointment_id}`)}>View</Button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
