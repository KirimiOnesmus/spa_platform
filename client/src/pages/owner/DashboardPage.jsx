import { useEffect, useState, useCallback, useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  RiArrowRightLine,
  RiCalendarLine,
  RiCheckboxCircleLine,
  RiClockwise2Line,
  RiMoneyDollarCircleLine,
  RiShoppingBag3Line,
  RiTeamLine,
  RiTimeLine,
  RiUserLine,
  RiAlertLine,
  RiRefreshLine,
} from 'react-icons/ri'
import { useSession } from '../../stores/session'
import { ROLES } from '../../lib/auth'
import ManagerDashboard from './ManagerDashboard'
import DispatchDashboard from '../dispatch/DispatchDashboard'
import { reportsApi, appointmentsApi, ordersApi } from '../../lib/api'
import { TablePagination } from '../../components/ui/DataTable'
import StatusBadge from '../../components/ui/StatusBadge'
import PageHeader from '../../components/ui/PageHeader'
import AvatarStack from '../../components/ui/AvatarStack'
import DashboardSkeleton from './DashboardSkeleton'
import InteractiveTrendChart from '../../components/ui/InteractiveTrendChart'
import { addDaysIso, formatDate, formatTime, publicBookingRef, todayIso, unwrapList, useAutoRefresh } from '../../lib/owner'
import { buildMonthlyValueSeries } from '../../lib/chartData'
import './OwnerDashboard.css'


const ACCENT = {
  indigo:  '#607d6b',
  violet:  '#7889a0',
  emerald: '#b8785d',
  amber:   '#ba8a43',
}

function getGreeting() {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

function fmtKES(value) {
  const num = parseFloat(value ?? 0)
  if (num >= 1_000_000) return `KES ${(num / 1_000_000).toFixed(1)}M`
  if (num >= 1_000)     return `KES ${(num / 1_000).toFixed(1)}k`
  return `KES ${num.toLocaleString('en-KE')}`
}

function fmtTrend(value) {
  if (value === null || value === undefined) return null
  const sign = value >= 0 ? '+' : ''
  return `${sign}${Number(value).toFixed(1)}%`
}


function MetricCard({ label, value, detail, trend, icon: Icon, accent }) {
  const trendText = fmtTrend(trend)
  return (
    <article className="dashboard-card owner-kpi" style={{ '--kpi-color': accent }}>
      <div className="flex items-start justify-between gap-3">
        <p className="owner-kpi-label">{label}</p>
        <div className="owner-kpi-icon">
          <Icon className="text-base" aria-hidden="true" />
        </div>
      </div>
      <div className="mt-4 flex items-end justify-between gap-3">
        <p className="owner-kpi-value">{value}</p>
        {trendText && (
          <span className={`rounded-full px-2 py-1 text-[11px] font-semibold ${
            trend >= 0
              ? 'bg-emerald-500/10 text-emerald-400'
              : 'bg-red-500/10 text-red-400'
          }`}>
            {trendText}
          </span>
        )}
      </div>
      {detail && <p className="owner-kpi-detail">{detail}</p>}
    </article>
  )
}

function SectionHeader({ icon: Icon, title, action, onAction }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-5 py-4">
      <div className="flex min-w-0 items-center gap-2.5">
        <Icon className="shrink-0 text-indigo-400" aria-hidden="true" />
        <h2 className="truncate text-sm font-semibold text-white">{title}</h2>
      </div>
      {action && (
        <button
          type="button"
          onClick={onAction}
          className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-indigo-400 transition-colors hover:text-indigo-300"
        >
          {action}
          <RiArrowRightLine aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

function ErrorBanner({ message, onRetry }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
      <span className="flex items-center gap-2">
        <RiAlertLine aria-hidden="true" />
        {message}
      </span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="flex shrink-0 items-center gap-1 text-xs font-semibold hover:text-red-300"
        >
          <RiRefreshLine aria-hidden="true" />
          Retry
        </button>
      )}
    </div>
  )
}

function EmptyRow({ message }) {
  return (
    <div className="px-5 py-8 text-center text-sm text-slate-500">{message}</div>
  )
}

const CATEGORY_COLORS = ['#3f6551', '#8c7a6b', '#a6b8a3', '#cfc4b8', '#b98067', '#718293']

function CategoryBreakdown({ rows }) {
  const [selected, setSelected] = useState(null)
  const categories = useMemo(() => {
    const totals = new Map()
    rows.forEach((row) => {
      const name = row.category_name || 'Uncategorized'
      totals.set(name, (totals.get(name) || 0) + Number(row.appointment_count || 0))
    })
    return [...totals.entries()].map(([name, count], index) => ({ name, count, color: CATEGORY_COLORS[index % CATEGORY_COLORS.length] }))
      .sort((a, b) => b.count - a.count)
  }, [rows])
  const total = categories.reduce((sum, item) => sum + item.count, 0)
  const gradient = categories.map((item, index) => {
    const cursor = categories.slice(0, index).reduce((sum, category) => sum + category.count, 0)
    const start = total ? (cursor / total) * 100 : 0
    const end = total ? ((cursor + item.count) / total) * 100 : 0
    return `${item.color} ${start}% ${end}%`
  }).join(', ')
  const focused = categories.find((item) => item.name === selected)

  return (
    <article className="dashboard-card min-w-0 overflow-hidden">
      <SectionHeader icon={RiShoppingBag3Line} title="Bookings by service category" />
      {total === 0 ? (
        <div className="category-empty-state">
          <div className="category-empty-ring" aria-hidden="true"><span><RiShoppingBag3Line /></span></div>
          <div className="category-empty-copy">
            <strong>Service mix will build here</strong>
            <p>Completed appointments will reveal which treatment categories are driving bookings.</p>
            <Link to="/app/appointments?create=1">Create a booking <RiArrowRightLine aria-hidden="true" /></Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-center gap-5 p-5 sm:grid-cols-[190px_minmax(0,1fr)]">
          <button
            type="button"
            onClick={() => setSelected(null)}
            aria-label="Show all service categories"
            className="mx-auto grid h-44 w-44 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--focus-ring)]"
            style={{ background: `conic-gradient(${gradient})` }}
          >
            <span className="grid h-[112px] w-[112px] content-center rounded-full border border-slate-800 bg-slate-900 text-center">
              <span className="font-display text-3xl font-semibold leading-none text-white">{focused?.count ?? total}</span>
              <span className="mt-1 text-[10px] text-slate-500">{focused ? 'bookings' : 'completed'}</span>
            </span>
          </button>
          <div className="grid gap-1.5">
            {categories.map((item) => (
              <button
                type="button"
                key={item.name}
                onClick={() => setSelected((current) => current === item.name ? null : item.name)}
                aria-pressed={selected === item.name}
                className={`flex min-h-10 items-center gap-2 rounded-lg px-2 text-left transition-colors ${selected === item.name ? 'bg-slate-800' : 'hover:bg-slate-800/60'}`}
              >
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                <span className="min-w-0 flex-1 truncate text-xs text-slate-300">{item.name}</span>
                <span className="tabular-nums text-xs font-semibold text-slate-200">{item.count}</span>
                <span className="w-9 text-right tabular-nums text-[10px] text-slate-500">{Math.round((item.count / total) * 100)}%</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="border-t border-slate-800 px-5 py-3 text-[10px] text-slate-500">Completed appointments · current month</div>
    </article>
  )
}

export default function DashboardPage() {
  const { user } = useSession()
  if (user?.role === ROLES.MANAGER) return <ManagerDashboard />
  if (user?.role === ROLES.DISPATCH) return <DispatchDashboard />
  return <OwnerDashboard />
}

function OwnerDashboard() {
  const { user } = useSession()
  const navigate = useNavigate()

  const [kpis,         setKpis]         = useState(null)
  const [appointments, setAppointments] = useState([])
  const [appointmentMeta, setAppointmentMeta] = useState({ total: 0, page: 1, pages: 1, limit: 9 })
  const [appointmentPage, setAppointmentPage] = useState(1)
  const [orders,       setOrders]       = useState([])
  const [staffOnShift, setStaffOnShift] = useState([])
  const [revenueTrend, setRevenueTrend] = useState([])
  const [serviceRevenue, setServiceRevenue] = useState([])

  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState(null)

  const load = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true)
      setError(null)
    }
    try {
      const today = todayIso()
      const horizon = addDaysIso(today, 30)
      const monthStart = `${today.slice(0, 7)}-01`

      const [kpiData, apptData, orderData, trendData, serviceData] = await Promise.all([
        reportsApi.getDashboard(),
        appointmentsApi.list({ from: today, to: horizon, sort: 'upcoming', page: appointmentPage, limit: 9 }),
        ordersApi.list({ limit: 5, sort: 'created_at', order: 'desc' }),
        reportsApi.getRevenueTrend({ from: addDaysIso(today, -180), to: today, granularity: 'monthly' }).catch(() => []),
        reportsApi.getRevenueByService({ from: monthStart, to: today }).catch(() => []),
      ])

      setKpis(kpiData)
      setAppointmentMeta(apptData?.meta || { total: 0, page: appointmentPage, pages: 1, limit: 9 })
      setRevenueTrend(unwrapList(trendData))
      setServiceRevenue(unwrapList(serviceData))

      const apptList = unwrapList(apptData).slice().sort((a, b) => {
        const dateCmp = String(a.scheduled_date || '').localeCompare(String(b.scheduled_date || ''))
        if (dateCmp !== 0) return dateCmp
        return String(a.scheduled_time || '').localeCompare(String(b.scheduled_time || ''))
      })
      setAppointments(apptList)

      // Extract on-shift staff names from today's appointments
      const staffNames = [...new Set(
        apptList
          .map(a => a.staff_name ?? a.staffName ?? a.staff)
          .filter(Boolean)
      )]
      setStaffOnShift(staffNames)

      // Orders
      const orderList = Array.isArray(orderData)
        ? orderData
        : (orderData?.orders ?? orderData?.data ?? [])
      setOrders(orderList)
    } catch (err) {
      if (!silent) setError(err.message ?? 'Failed to load dashboard data')
    } finally {
      if (!silent) setLoading(false)
    }
  }, [appointmentPage])

  const refresh = useCallback(() => load(true), [load])
  // Fetch dashboard data asynchronously when the page opens.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load() }, [load])
  useAutoRefresh(refresh, 15000)

  if (loading) return <DashboardSkeleton />

  
  const todayAppts      = kpis?.today?.appointments ?? {}
  const totalAppts      = todayAppts.total ?? appointmentMeta.total
  const confirmedAppts  = todayAppts.confirmed ?? appointments.filter(a => a.status === 'confirmed').length
  const thisMonthRev    = kpis?.thisMonth?.revenue ?? 0
  const revenueGrowth   = kpis?.thisMonth?.revenueGrowth ?? null
  const pendingOrders   = kpis?.pendingOrders ?? orders.length
  const avgRating       = kpis?.thisMonth?.avgRating ?? null
  const lowStockCount   = kpis?.lowStockCount ?? 0
  const revenueChart = buildMonthlyValueSeries(revenueTrend, todayIso())

  const kpiCards = [
    {
      label:  'Appointments today',
      value:  String(totalAppts),
      detail: `${confirmedAppts} confirmed`,
      trend:  null,
      icon:   RiCalendarLine,
      accent: ACCENT.indigo,
    },
    {
      label:  'Pending orders',
      value:  String(pendingOrders),
      detail: 'awaiting fulfilment',
      trend:  null,
      icon:   RiShoppingBag3Line,
      accent: ACCENT.violet,
    },
    {
      label:  'Revenue this month',
      value:  fmtKES(thisMonthRev),
      detail: revenueGrowth !== null ? 'vs last month' : 'month to date',
      trend:  revenueGrowth,
      icon:   RiMoneyDollarCircleLine,
      accent: ACCENT.emerald,
    },
    {
      label:  avgRating ? 'Avg rating this month' : 'Low stock alerts',
      value:  avgRating ? `${avgRating} / 5` : String(lowStockCount),
      detail: avgRating ? 'customer satisfaction' : 'products below threshold',
      trend:  null,
      icon:   avgRating ? RiUserLine : RiAlertLine,
      accent: ACCENT.amber,
    },
  ]

  const dateLabel = new Date().toLocaleDateString('en-KE', {
    weekday: 'long',
    year:    'numeric',
    month:   'long',
    day:     'numeric',
  })

  return (
    <div className="owner-dashboard">

      <PageHeader
        size="dash"
        eyebrow={user?.tenant?.name ?? 'Management'}
        title={`${getGreeting()}, ${user?.name?.split(' ')[0] ?? 'there'}.`}
        lede={dateLabel}
        actions={
          staffOnShift.length > 0 ? (
            <div className="flex items-center gap-3">
              <AvatarStack names={staffOnShift} />
              <div>
                <p className="text-xs font-semibold text-slate-300">{staffOnShift.length} staff on shift</p>
                <p className="text-xs text-slate-500">Today&apos;s active team</p>
              </div>
            </div>
          ) : null
        }
      />

      {/* Error banner */}
      {error && <ErrorBanner message={error} onRetry={() => load()} />}

      {/* KPI cards */}
      <section aria-label="Key metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpiCards.map(item => (
          <MetricCard key={item.label} {...item} />
        ))}
      </section>

      <section className="owner-dashboard-insights" aria-label="Performance insights">
        <InteractiveTrendChart
          title="Revenue progress"
          description="Confirmed revenue by month · last six months"
          data={revenueChart}
          valueFormatter={fmtKES}
          axisFormatter={(value) => value >= 1000 ? `${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k` : Math.round(value).toLocaleString('en-KE')}
        />
        <CategoryBreakdown rows={serviceRevenue} />
      </section>

      {/* Main operational view */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(320px,1fr)]">

        {/* Today's schedule */}
        <div className="dashboard-card overflow-hidden">
          <SectionHeader icon={RiCalendarLine} title="Upcoming appointments" action="View all" onAction={() => navigate('/app/appointments')} />
          <div className="divide-y divide-slate-800">
            {appointments.length === 0
              ? <EmptyRow message="No upcoming appointments in the next 14 days." />
              : appointments.map(apt => {
                  const displayTime = formatTime(apt.scheduled_time ?? apt.start_time ?? apt.startTime ?? apt.time)
                  const customer = apt.customer_name ?? apt.customerName ?? apt.customer ?? '—'
                  const service  = apt.service_name  ?? apt.serviceName  ?? apt.service  ?? '—'
                  const staff    = apt.staff_name    ?? apt.staffName    ?? apt.staff    ?? ''
                  const status   = apt.status ?? 'scheduled'
                  const when = formatDate(apt.scheduled_date)

                  return (
                    <button
                      key={apt.appointment_id ?? apt.id}
                      type="button"
                      disabled={!apt.appointment_id}
                      onClick={() => navigate(`/app/appointments/${apt.appointment_id}`)}
                      className="owner-dashboard-row grid w-full grid-cols-[72px_minmax(0,1fr)_auto] items-center gap-3 px-5 py-4 text-left transition-colors hover:bg-slate-800/30 sm:grid-cols-[88px_minmax(0,1fr)_auto]"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-200">{displayTime || '—'}</p>
                        <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                          <RiTimeLine aria-hidden="true" />
                          {when}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-200">{customer}</p>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {publicBookingRef(apt.appointment_id)} · {service} · {staff || 'Unassigned'}
                        </p>
                      </div>
                      <StatusBadge status={status} />
                    </button>
                  )
                })
            }
          </div>
          <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/30 px-5 py-3">
            <p className="text-xs text-slate-500">{appointmentMeta.total} upcoming in the next 30 days</p>
            <div className="flex items-center gap-1 text-xs font-medium text-emerald-400">
              <RiCheckboxCircleLine aria-hidden="true" />
              {confirmedAppts} confirmed
            </div>
          </div>
          {appointmentMeta.pages > 1 && (
            <div className="border-t border-slate-800 px-4 py-3">
              <TablePagination
                page={appointmentMeta.page}
                pages={appointmentMeta.pages}
                onPageChange={setAppointmentPage}
                label={`${((appointmentMeta.page - 1) * 9) + 1}–${Math.min(appointmentMeta.page * 9, appointmentMeta.total)} of ${appointmentMeta.total}`}
              />
            </div>
          )}
        </div>

        {/* Recent orders */}
        <div className="dashboard-card overflow-hidden">
          <SectionHeader icon={RiShoppingBag3Line} title="Recent orders" action="Open orders" onAction={() => navigate('/app/orders')} />
          <div className="divide-y divide-slate-800">
            {orders.length === 0
              ? <EmptyRow message="No recent orders." />
              : orders.map(order => {
                  const orderId  = order.order_number ?? order.orderId ?? order.id ?? '—'
                  const product  = order.summary ?? order.item_summary ?? order.product ?? 'Order'
                  const amount   = order.total_amount ?? order.amount
                  const status   = order.status ?? 'pending'

                  return (
                    <button
                      key={order.order_id ?? order.id}
                      type="button"
                      disabled={!order.order_id}
                      onClick={() => navigate(`/app/orders/${order.order_id}`)}
                      className="owner-dashboard-row w-full px-5 py-4 text-left transition-colors hover:bg-slate-800/30"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-mono text-[11px] text-slate-500">{orderId}</p>
                          <p className="mt-1 truncate text-sm font-semibold text-slate-200">{product}</p>
                          {amount != null && (
                            <p className="mt-1 text-xs font-medium text-emerald-400">{fmtKES(amount)}</p>
                          )}
                        </div>
                        <StatusBadge status={status} />
                      </div>
                    </button>
                  )
                })
            }
          </div>
          <div className="border-t border-slate-800 px-5 py-3">
            <button type="button" onClick={() => navigate('/app/orders')} className="text-xs font-semibold text-indigo-400 hover:text-indigo-300">
              All orders
            </button>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <article className="dashboard-card p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-slate-500">Avg rating this month</p>
              <p className="mt-2 text-lg font-bold text-white">
                {avgRating ? `${avgRating} / 5` : '—'}
              </p>
            </div>
            <div className="rounded-xl bg-indigo-500/10 p-2.5 text-indigo-400">
              <RiClockwise2Line aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-sm text-slate-400">
            {avgRating
              ? 'Based on completed appointments this month.'
              : 'No ratings recorded yet this month.'}
          </p>
        </article>

        {/* Team coverage */}
        <article className="dashboard-card p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-slate-500">Team coverage</p>
              <p className="mt-2 text-lg font-bold text-white">
                {staffOnShift.length > 0 ? `${staffOnShift.length} active staff` : 'No staff today'}
              </p>
            </div>
            <div className="rounded-xl bg-violet-500/10 p-2.5 text-violet-400">
              <RiTeamLine aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-sm text-slate-400">
            {staffOnShift.length > 0
              ? 'Staff with appointments scheduled for today.'
              : 'No appointments found for today.'}
          </p>
          {lowStockCount > 0 && (
            <p className="mt-2 flex items-center gap-1 text-xs font-semibold text-amber-400">
              <RiAlertLine aria-hidden="true" />
              {lowStockCount} product{lowStockCount !== 1 ? 's' : ''} low on stock
            </p>
          )}
        </article>
      </section>
    </div>
  )
}
