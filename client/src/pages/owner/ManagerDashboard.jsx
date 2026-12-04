import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  RiArrowRightLine,
  RiCalendarLine,
  RiCheckboxCircleLine,
  RiMapPinLine,
  RiRefreshLine,
  RiShoppingBag3Line,
  RiTeamLine,
  RiTimeLine,
} from 'react-icons/ri'
import { useSession } from '../../stores/session'
import { appointmentsApi, attendanceApi, ordersApi, reportsApi } from '../../lib/api'
import { addDaysIso, formatDate, formatTime, greeting, publicBookingRef, todayIso, todayLabel, unwrapList } from '../../lib/owner'
import StatusBadge from '../../components/ui/StatusBadge'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import { ErrorState, LoadingState } from '../../components/ui/States'
import InteractiveTrendChart from '../../components/ui/InteractiveTrendChart'
import { buildDailyCountSeries } from '../../lib/chartData'

function DashboardCardHeader({ icon: Icon, title, count, action, onAction }) {
  return (
    <div className="manager-card-header">
      <div className="manager-card-heading">
        <Icon aria-hidden="true" />
        <h2>{title}</h2>
        {count != null ? <span className="manager-card-count tabular-nums">{count}</span> : null}
      </div>
      {action ? <button type="button" className="manager-card-action" onClick={onAction}>{action}<RiArrowRightLine aria-hidden="true" /></button> : null}
    </div>
  )
}

export default function ManagerDashboard() {
  const { user } = useSession()
  const navigate = useNavigate()
  const [kpis, setKpis] = useState(null)
  const [floor, setFloor] = useState([])
  const [appointments, setAppointments] = useState([])
  const [appointmentsTotal, setAppointmentsTotal] = useState(0)
  const [appointmentDailyCounts, setAppointmentDailyCounts] = useState([])
  const [orders, setOrders] = useState([])
  const [readyOrderCount, setReadyOrderCount] = useState(0)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true)
    else setLoading(true)
    try {
      const today = todayIso()
      const [kpi, floorRows, appts, chartResult, orderRows] = await Promise.all([
        reportsApi.getDashboard(),
        attendanceApi.floor(),
        appointmentsApi.list({ from: today, to: addDaysIso(today, 30), sort: 'upcoming', limit: 9 }),
        appointmentsApi.list({ from: today, to: addDaysIso(today, 6), limit: 1 }),
        ordersApi.list({ status: 'ready_for_release', limit: 9 }),
      ])
      setKpis(kpi)
      setFloor(Array.isArray(floorRows) ? floorRows : unwrapList(floorRows))
      setAppointments(unwrapList(appts))
      setAppointmentsTotal(Number(appts?.meta?.total ?? 0))
      setAppointmentDailyCounts(chartResult?.meta?.summary?.dailyCounts || [])
      setOrders(unwrapList(orderRows))
      setReadyOrderCount(Number(orderRows?.meta?.total ?? orderRows?.meta?.summary?.readyForRelease ?? 0))
      setError(null)
    } catch (loadError) {
      setError(loadError.message || 'Could not load manager dashboard')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  // Fetch dashboard data asynchronously when the page opens.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load() }, [load])

  const ops = kpis?.operations || kpis || {}
  const readyOrders = orders
  const onBreak = floor.filter((staff) => staff.onBreak)
  const appointmentsToday = ops.appointmentsToday ?? Number(appointmentDailyCounts.find((row) => row.scheduled_date === todayIso())?.count || 0)
  const appointmentsChart = buildDailyCountSeries({ rows: appointmentDailyCounts, startDate: todayIso(), days: 7, dateAccessor: (row) => row.scheduled_date, valueAccessor: (row) => row.count })
  const upcomingAppointments = useMemo(() => [...appointments]
    .sort((left, right) => {
      const dateOrder = String(left.scheduled_date || '').localeCompare(String(right.scheduled_date || ''))
      if (dateOrder) return dateOrder
      return String(left.scheduled_time || '').localeCompare(String(right.scheduled_time || ''))
    })
    .slice(0, 8), [appointments])

  if (loading) return <LoadingState label="Loading your shift overview…" />

  const metrics = [
    { label: 'Appointments today', value: appointmentsToday, icon: RiCalendarLine, hint: 'Scheduled across your branches' },
    { label: 'Staff on the floor', value: floor.length, icon: RiTeamLine, hint: `${onBreak.length} currently on break` },
    { label: 'Orders to release', value: readyOrderCount || readyOrders.length, icon: RiShoppingBag3Line, hint: 'Ready for collection or dispatch' },
  ]

  return (
    <div className="owner-dashboard manager-dashboard mx-auto w-full max-w-[1440px]">
      <PageHeader
        size="dash"
        eyebrow="MANAGER WORKSPACE"
        title={`${greeting()}, ${user?.name?.split(' ')[0] || 'there'}.`}
        lede={`Your shift overview · ${todayLabel()}`}
        actions={<Button variant="secondary" icon={RiRefreshLine} loading={refreshing} onClick={() => load(true)}>Refresh</Button>}
      />

      {error ? <ErrorState message={error} action={<Button size="sm" variant="secondary" icon={RiRefreshLine} onClick={() => load(true)}>Try again</Button>} /> : null}

      <section className="manager-metric-grid" aria-label="Today's operations">
        {metrics.map(({ label, value, icon: Icon, hint }) => (
          <article key={label} className="dashboard-card manager-metric p-5">
            <div className="manager-metric-topline">
              <p>{label}</p>
              <span className="manager-metric-icon"><Icon aria-hidden="true" /></span>
            </div>
            <p className="manager-metric-value tabular-nums">{Number(value || 0).toLocaleString('en-KE')}</p>
            <p className="manager-metric-hint">{hint}</p>
          </article>
        ))}
      </section>

      <InteractiveTrendChart
        title="Appointment flow"
        description="Appointments scheduled each day · next seven days"
        data={appointmentsChart}
        valueFormatter={(value) => `${value} ${value === 1 ? 'appointment' : 'appointments'}`}
      />

      <section className="manager-dashboard-grid" aria-label="Shift operations">
        <article className="dashboard-card manager-panel manager-appointments-panel">
          <DashboardCardHeader icon={RiCalendarLine} title="Upcoming appointments" count={appointmentsTotal} action="All appointments" onAction={() => navigate('/app/appointments')} />
          {upcomingAppointments.length ? (
            <div className="manager-list">
              {upcomingAppointments.map((row) => (
                <button key={row.appointment_id} type="button" className="manager-list-row" onClick={() => navigate(`/app/appointments/${row.appointment_id}`)}>
                  <span className="manager-time-block">
                    <strong className="tabular-nums">{formatTime(row.scheduled_time ?? row.start_time ?? row.startTime)}</strong>
                    <small>{formatDate(row.scheduled_date)}</small>
                  </span>
                  <span className="manager-appointment-copy">
                    <strong>{row.customer_name || 'Customer'}</strong>
                    <small>{publicBookingRef(row.appointment_id)} · {row.service_name || 'Service'} · {row.staff_name || 'Unassigned'}</small>
                  </span>
                  <StatusBadge status={row.status || 'scheduled'} />
                </button>
              ))}
            </div>
          ) : (
            <div className="manager-empty"><RiCalendarLine aria-hidden="true" /><strong>No upcoming appointments</strong><span>New bookings for the next 30 days will appear here.</span></div>
          )}
          <div className="manager-panel-footer">
            <span><RiCheckboxCircleLine aria-hidden="true" /> {appointmentsToday} scheduled today</span>
            <span><RiTimeLine aria-hidden="true" /> Next 30 days</span>
          </div>
        </article>

        <div className="manager-side-stack">
          <article className="dashboard-card manager-panel">
            <DashboardCardHeader icon={RiTeamLine} title="Team on the floor" count={floor.length} action="Staff" onAction={() => navigate('/app/staff')} />
            {floor.length ? (
              <div className="manager-list manager-compact-list">
                {floor.slice(0, 5).map((row) => (
                  <div key={row.userId} className="manager-staff-row">
                    <span className="manager-person-mark">{String(row.name || 'S').split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span>
                    <span className="manager-person-copy"><strong>{row.name}</strong><small><RiMapPinLine aria-hidden="true" /> {row.branchName || 'Branch'} · {row.jobTitle || row.role}</small></span>
                    <StatusBadge status={row.onBreak ? 'busy' : 'open'} />
                  </div>
                ))}
              </div>
            ) : (
              <div className="manager-empty manager-empty-compact"><RiTeamLine aria-hidden="true" /><strong>No one is clocked in</strong><span>Staff attendance will appear when the team starts their shift.</span></div>
            )}
            {floor.length > 5 ? <button type="button" className="manager-more-link" onClick={() => navigate('/app/attendance')}>View all {floor.length} staff <RiArrowRightLine aria-hidden="true" /></button> : null}
          </article>

          <article className="dashboard-card manager-panel">
          <DashboardCardHeader icon={RiShoppingBag3Line} title="Orders to release" count={readyOrderCount || readyOrders.length} action="Orders" onAction={() => navigate('/app/orders')} />
            {readyOrders.length ? (
              <div className="manager-list manager-compact-list">
                {readyOrders.slice(0, 4).map((row) => (
                  <button key={row.order_id} type="button" className="manager-order-row" onClick={() => navigate(`/app/orders/${row.order_id}`)}>
                    <span className="manager-order-copy"><strong>{row.customer_name || row.order_number || 'Order'}</strong><small>{row.order_number || 'Order'} · {row.status.replaceAll('_', ' ')}</small></span>
                    <RiArrowRightLine aria-hidden="true" />
                  </button>
                ))}
              </div>
            ) : (
              <div className="manager-empty manager-empty-compact"><RiCheckboxCircleLine aria-hidden="true" /><strong>All caught up</strong><span>No orders are waiting for release.</span></div>
            )}
          </article>
        </div>
      </section>
    </div>
  )
}
