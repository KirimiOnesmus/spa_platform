import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  RiArrowRightLine,
  RiCalendarLine,
  RiCheckboxCircleLine,
  RiRefreshLine,
  RiTimeLine,
  RiUserLine,
} from 'react-icons/ri'
import { useSession } from '../../stores/session'
import ClockCard from '../../components/ops/ClockCard'
import StatusBadge from '../../components/ui/StatusBadge'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import { ErrorState, LoadingState } from '../../components/ui/States'
import InteractiveTrendChart from '../../components/ui/InteractiveTrendChart'
import { appointmentsApi } from '../../lib/api'
import { addDaysIso, formatClock, greeting, todayIso, todayLabel, unwrapList } from '../../lib/owner'
import { buildDailyCountSeries } from '../../lib/chartData'

export default function StaffDashboard() {
  const { user } = useSession()
  const navigate = useNavigate()
  const [rows, setRows] = useState([])
  const [week, setWeek] = useState([])
  const [month, setMonth] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(null)
  const today = todayIso()

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true)
    else setLoading(true)
    const monthStart = `${today.slice(0, 8)}01`
    try {
      const [dayRes, weekRes, monthRes] = await Promise.all([
        appointmentsApi.list({ date: today, limit: 50 }),
        appointmentsApi.list({ from: addDaysIso(today, -6), to: today, limit: 100 }),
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
      setRefreshing(false)
    }
  }, [today])

  // Fetch dashboard data asynchronously when the page opens.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load() }, [load])

  const stats = useMemo(() => {
    const completed = rows.filter((r) => r.status === 'completed').length
    const remaining = rows.filter((r) => !['completed', 'cancelled', 'no_show'].includes(r.status)).length
    return { day: rows.length, week: week.length, month: month.length, completed, remaining }
  }, [rows, week, month])

  const next = useMemo(() => {
    const currentTime = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Nairobi',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date())
    return rows
      .filter((r) => !['completed', 'cancelled', 'no_show'].includes(r.status))
      .filter((r) => !r.scheduled_time || String(r.scheduled_time).slice(0, 5) >= currentTime)
      .sort((a, b) => String(a.scheduled_time).localeCompare(String(b.scheduled_time)))[0] || null
  }, [rows])
  const weekChart = buildDailyCountSeries({ rows: week, startDate: addDaysIso(today, -6), days: 7, dateAccessor: (row) => row.scheduled_date })

  if (loading) return <LoadingState label="Loading your day…" />

  const metrics = [
    { label: "Today's appointments", value: stats.day, icon: RiCalendarLine },
    { label: 'Completed', value: stats.completed, icon: RiCheckboxCircleLine },
    { label: 'Remaining', value: stats.remaining, icon: RiTimeLine },
    { label: 'Last 7 days', value: stats.week, icon: RiCalendarLine },
    { label: 'This month', value: stats.month, icon: RiUserLine },
  ]

  return (
    <div className="staff-page staff-dashboard">
      <PageHeader
        size="dash"
        eyebrow="STAFF WORKSPACE"
        title={`${greeting()}, ${user?.name?.split(' ')[0] || 'there'}.`}
        lede={`${user?.tenant?.name || 'Your branch'} · ${todayLabel()}`}
        actions={<Button variant="secondary" icon={RiRefreshLine} loading={refreshing} onClick={() => load(true)}>Refresh</Button>}
      />
      {error && <ErrorState message={error} action={<Button size="sm" variant="secondary" icon={RiRefreshLine} onClick={() => load(true)}>Try again</Button>} />}

      <section className="staff-metric-grid" aria-label="Appointment summary">
        {metrics.map(({ label, value, icon: Icon }) => (
          <article key={label} className="dashboard-card staff-metric">
            <div className="staff-metric-heading"><span>{label}</span><Icon aria-hidden="true" /></div>
            <strong className="tabular-nums">{value}</strong>
          </article>
        ))}
      </section>

      <InteractiveTrendChart
        title="Weekly appointment progress"
        description="Your scheduled appointments by day · last seven days"
        data={weekChart}
        valueFormatter={(value) => `${value} ${value === 1 ? 'appointment' : 'appointments'}`}
      />

      <section className="staff-focus-grid" aria-label="Shift tools">
        <ClockCard />
        <article className="dashboard-card staff-next-appointment">
          <div className="staff-next-heading"><span>UP NEXT</span><RiTimeLine aria-hidden="true" /></div>
          {next ? (
            <>
              <p className="staff-next-time tabular-nums">{formatClock(next.scheduled_time)}</p>
              <p className="staff-next-customer">{next.customer_name || 'Customer'}</p>
              <p className="staff-next-service">{next.service_name || 'Service'}{next.duration_minutes ? ` · ${next.duration_minutes} minutes` : ''}</p>
              <Button size="sm" variant="secondary" icon={RiArrowRightLine} onClick={() => navigate(`/staff/appointments/${next.appointment_id}`)}>View appointment</Button>
            </>
          ) : (
            <div className="staff-next-empty"><RiCheckboxCircleLine aria-hidden="true" /><strong>You're up to date</strong><span>No remaining appointments are scheduled today.</span></div>
          )}
        </article>
      </section>

      <section className="dashboard-card staff-today-panel" aria-labelledby="staff-today-title">
        <div className="staff-panel-heading"><div><p>SHIFT PLAN</p><h2 id="staff-today-title">Today's schedule</h2></div><span className="staff-schedule-count tabular-nums">{rows.length} appointments</span></div>
        {rows.length ? rows.map((row) => (
          <button key={row.appointment_id} type="button" className="staff-today-row" onClick={() => navigate(`/staff/appointments/${row.appointment_id}`)}>
            <span className="staff-today-time tabular-nums">{formatClock(row.scheduled_time)}</span>
            <span className="staff-today-copy"><strong>{row.customer_name || 'Customer'}</strong><small>{row.service_name || 'Service'}</small></span>
            <StatusBadge status={row.status} />
          </button>
        )) : error ? null : (
          <div className="staff-next-empty"><RiCalendarLine aria-hidden="true" /><strong>No appointments assigned today</strong><span>Your schedule is clear for today.</span></div>
        )}
      </section>
    </div>
  )
}
