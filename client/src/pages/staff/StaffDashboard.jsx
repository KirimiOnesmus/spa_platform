import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSession } from '../../stores/session'
import ClockCard from '../../components/ops/ClockCard'
import StatusBadge from '../../components/ui/StatusBadge'
import Button from '../../components/ui/Button'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { appointmentsApi } from '../../lib/api'
import { formatClock, greeting, todayLabel, unwrapList } from '../../lib/owner'

export default function StaffDashboard() {
  const { user } = useSession()
  const navigate = useNavigate()
  const [rows, setRows] = useState([])
  const [week, setWeek] = useState([])
  const [month, setMonth] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const today = new Date().toISOString().slice(0, 10)

  const load = useCallback(async () => {
    const monthStart = `${today.slice(0, 8)}01`
    const weekStart = new Date()
    weekStart.setDate(weekStart.getDate() - 6)
    try {
      const [dayRes, weekRes, monthRes] = await Promise.all([
        appointmentsApi.list({ date: today, limit: 50 }),
        appointmentsApi.list({ from: weekStart.toISOString().slice(0, 10), to: today, limit: 100 }),
        appointmentsApi.list({ from: monthStart, to: today, limit: 200 }),
      ])
      setRows(unwrapList(dayRes))
      setWeek(unwrapList(weekRes))
      setMonth(unwrapList(monthRes))
      setError(null)
    } catch (err) {
      setError(err.message || 'Could not load your overview')
    } finally {
      setLoading(false)
    }
  }, [today])

  useEffect(() => { load() }, [load])

  const stats = useMemo(() => {
    const completed = rows.filter((r) => r.status === 'completed').length
    const remaining = rows.filter((r) => !['completed', 'cancelled', 'no_show'].includes(r.status)).length
    return { day: rows.length, week: week.length, month: month.length, completed, remaining }
  }, [rows, week, month])

  const next = useMemo(() => {
    return rows
      .filter((r) => !['completed', 'cancelled', 'no_show'].includes(r.status))
      .sort((a, b) => String(a.scheduled_time).localeCompare(String(b.scheduled_time)))[0] || null
  }, [rows])

  if (loading) return <LoadingState label="Loading your day…" />

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-6">
      <section className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[28px] font-bold text-white">{greeting()}, {user?.name?.split(' ')[0] || 'there'}.</h1>
          <p className="mt-1 text-sm text-slate-500">{user?.tenant?.name || 'Your branch'}</p>
        </div>
        <p className="text-sm text-slate-500">{todayLabel()}</p>
      </section>
      {error && <ErrorState message={error} />}

      <section className="grid gap-4 sm:grid-cols-3">
        <article className="dashboard-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Today's appointments</p>
          <p className="mt-3 text-3xl font-bold text-white">{stats.day}</p>
        </article>
        <article className="dashboard-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Completed</p>
          <p className="mt-3 text-3xl font-bold text-white">{stats.completed}</p>
        </article>
        <article className="dashboard-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Remaining</p>
          <p className="mt-3 text-3xl font-bold text-white">{stats.remaining}</p>
        </article>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <article className="dashboard-card p-5">
          <p className="text-xs text-slate-500">This week</p>
          <p className="mt-2 text-2xl font-bold text-white">{stats.week}</p>
        </article>
        <article className="dashboard-card p-5">
          <p className="text-xs text-slate-500">This month</p>
          <p className="mt-2 text-2xl font-bold text-white">{stats.month}</p>
        </article>
      </section>

      <ClockCard />

      {next && (
        <article className="dashboard-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-400">Next appointment</p>
          <p className="mt-3 text-lg font-bold text-white">{formatClock(next.scheduled_time)}</p>
          <p className="mt-1 text-sm text-slate-200">{next.customer_name}</p>
          <p className="text-sm text-slate-500">{next.service_name}{next.duration_minutes ? ` · ${next.duration_minutes} minutes` : ''}</p>
          <div className="mt-4">
            <Button onClick={() => navigate(`/staff/appointments/${next.appointment_id}`)}>View appointment</Button>
          </div>
        </article>
      )}

      <article className="dashboard-card overflow-hidden">
        <div className="border-b border-slate-800 px-5 py-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">Today's schedule</h2>
        </div>
        {rows.length === 0 && <p className="px-5 py-6 text-sm text-slate-500">No appointments assigned today.</p>}
        {rows.map((row) => (
          <button
            key={row.appointment_id}
            type="button"
            className="grid w-full grid-cols-[88px_minmax(0,1fr)_auto] items-center gap-3 border-b border-slate-800 px-5 py-3 text-left last:border-0 hover:bg-slate-800/30"
            onClick={() => navigate(`/staff/appointments/${row.appointment_id}`)}
          >
            <p className="text-sm font-semibold text-slate-200">{formatClock(row.scheduled_time)}</p>
            <div className="min-w-0">
              <p className="truncate text-sm text-white">{row.customer_name}</p>
              <p className="truncate text-xs text-slate-500">{row.service_name}</p>
            </div>
            <StatusBadge status={row.status} />
          </button>
        ))}
      </article>
    </div>
  )
}
