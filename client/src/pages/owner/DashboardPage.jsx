import { useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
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
import StatusBadge from '../../components/ui/StatusBadge'
import AvatarStack from '../../components/ui/AvatarStack'
import DashboardSkeleton from './DashboardSkeleton'
import { addDaysIso, formatDate, formatTime, publicBookingRef, todayIso, unwrapList, useAutoRefresh } from '../../lib/owner'


const ACCENT = {
  indigo:  'text-indigo-400 bg-indigo-500/10',
  violet:  'text-violet-400 bg-violet-500/10',
  emerald: 'text-emerald-400 bg-emerald-500/10',
  amber:   'text-amber-400 bg-amber-500/10',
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
    <article className="dashboard-card p-5 transition-shadow hover:shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold text-slate-500">{label}</p>
        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${ACCENT[accent]}`}>
          <Icon className="text-base" aria-hidden="true" />
        </div>
      </div>
      <div className="mt-4 flex items-end justify-between gap-3">
        <p className="text-2xl font-bold tracking-tight text-white">{value}</p>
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
      {detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}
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
  const [orders,       setOrders]       = useState([])
  const [staffOnShift, setStaffOnShift] = useState([])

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

      const [kpiData, apptData, orderData] = await Promise.all([
        reportsApi.getDashboard(),
        appointmentsApi.list({ from: today, to: horizon, limit: 50 }),
        ordersApi.list({ limit: 5, sort: 'created_at', order: 'desc' }),
      ])

      setKpis(kpiData)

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
  }, [])

  const refresh = useCallback(() => load(true), [load])
  useEffect(() => { load() }, [load])
  useAutoRefresh(refresh, 15000)

  if (loading) return <DashboardSkeleton />

  
  const todayAppts      = kpis?.today?.appointments ?? {}
  const totalAppts      = todayAppts.total ?? appointments.length
  const confirmedAppts  = todayAppts.confirmed ?? appointments.filter(a => a.status === 'confirmed').length
  const thisMonthRev    = kpis?.thisMonth?.revenue ?? 0
  const revenueGrowth   = kpis?.thisMonth?.revenueGrowth ?? null
  const pendingOrders   = kpis?.pendingOrders ?? orders.length
  const avgRating       = kpis?.thisMonth?.avgRating ?? null
  const lowStockCount   = kpis?.lowStockCount ?? 0

  const kpiCards = [
    {
      label:  'Appointments today',
      value:  String(totalAppts),
      detail: `${confirmedAppts} confirmed`,
      trend:  null,
      icon:   RiCalendarLine,
      accent: 'indigo',
    },
    {
      label:  'Pending orders',
      value:  String(pendingOrders),
      detail: 'awaiting fulfilment',
      trend:  null,
      icon:   RiShoppingBag3Line,
      accent: 'violet',
    },
    {
      label:  'Revenue this month',
      value:  fmtKES(thisMonthRev),
      detail: revenueGrowth !== null ? 'vs last month' : 'month to date',
      trend:  revenueGrowth,
      icon:   RiMoneyDollarCircleLine,
      accent: 'emerald',
    },
    {
      label:  avgRating ? 'Avg rating this month' : 'Low stock alerts',
      value:  avgRating ? `${avgRating} / 5` : String(lowStockCount),
      detail: avgRating ? 'customer satisfaction' : 'products below threshold',
      trend:  null,
      icon:   avgRating ? RiUserLine : RiAlertLine,
      accent: 'amber',
    },
  ]

  const dateLabel = new Date().toLocaleDateString('en-KE', {
    weekday: 'long',
    year:    'numeric',
    month:   'long',
    day:     'numeric',
  })

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-6">

      {/* Page heading */}
      <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between animate-fade-up">
        <div className="min-w-0">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-indigo-400">
            {user?.tenant?.name ?? 'Management'}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-[32px]">
            {getGreeting()}, {user?.name?.split(' ')[0] ?? 'there'}.
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">{dateLabel}</p>
        </div>
        {staffOnShift.length > 0 && (
          <div className="flex items-center gap-3">
            <AvatarStack names={staffOnShift} />
            <div>
              <p className="text-xs font-semibold text-slate-300">{staffOnShift.length} staff on shift</p>
              <p className="text-xs text-slate-500">Today&apos;s active team</p>
            </div>
          </div>
        )}
      </section>

      {/* Error banner */}
      {error && <ErrorBanner message={error} onRetry={() => load()} />}

      {/* KPI cards */}
      <section aria-label="Key metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpiCards.map(item => (
          <MetricCard key={item.label} {...item} />
        ))}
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
                    <div
                      key={apt.appointment_id ?? apt.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => apt.appointment_id && navigate(`/app/appointments/${apt.appointment_id}`)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && apt.appointment_id) navigate(`/app/appointments/${apt.appointment_id}`) }}
                      className="grid grid-cols-[72px_minmax(0,1fr)_auto] items-center gap-3 px-5 py-4 transition-colors hover:bg-slate-800/30 sm:grid-cols-[88px_minmax(0,1fr)_auto] cursor-pointer"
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
                    </div>
                  )
                })
            }
          </div>
          <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/30 px-5 py-3">
            <p className="text-xs text-slate-500">{appointments.length} upcoming in the next 30 days</p>
            <div className="flex items-center gap-1 text-xs font-medium text-emerald-400">
              <RiCheckboxCircleLine aria-hidden="true" />
              {confirmedAppts} confirmed
            </div>
          </div>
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
                    <div
                      key={order.order_id ?? order.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => order.order_id && navigate(`/app/orders/${order.order_id}`)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && order.order_id) navigate(`/app/orders/${order.order_id}`) }}
                      className="px-5 py-4 transition-colors hover:bg-slate-800/30 cursor-pointer"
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
                    </div>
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

      {/* Secondary summary */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">

        {/* Revenue progress */}
        <article className="dashboard-card p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-slate-500">Revenue this month</p>
              <p className="mt-2 text-xl font-bold text-white">{fmtKES(thisMonthRev)}</p>
            </div>
            <div className="rounded-xl bg-emerald-500/10 p-2.5 text-emerald-400">
              <RiMoneyDollarCircleLine aria-hidden="true" />
            </div>
          </div>
          {revenueGrowth !== null && (
            <>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full rounded-full ${revenueGrowth >= 0 ? 'bg-emerald-500' : 'bg-red-500'}`}
                  style={{ width: `${Math.min(Math.abs(revenueGrowth), 100)}%` }}
                />
              </div>
              <div className="mt-2 flex justify-between text-xs text-slate-500">
                <span>{revenueGrowth >= 0 ? '+' : ''}{revenueGrowth}% vs last month</span>
              </div>
            </>
          )}
        </article>

        {/* Top service (from KPI data if available, else static placeholder) */}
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
