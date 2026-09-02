import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RiCalendarLine, RiShoppingBag3Line, RiTeamLine, RiTimeLine } from 'react-icons/ri'
import { useSession } from '../../stores/session'
import { appointmentsApi, attendanceApi, ordersApi, reportsApi } from '../../lib/api'
import { addDaysIso, formatDate, formatTime, greeting, publicBookingRef, todayIso, todayLabel, unwrapList } from '../../lib/owner'
import StatusBadge from '../../components/ui/StatusBadge'
import Button from '../../components/ui/Button'
import { ErrorState, LoadingState } from '../../components/ui/States'

export default function ManagerDashboard() {
  const { user } = useSession()
  const navigate = useNavigate()
  const [kpis, setKpis] = useState(null)
  const [floor, setFloor] = useState([])
  const [appointments, setAppointments] = useState([])
  const [orders, setOrders] = useState([])
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    const today = todayIso()
    try {
      const [kpi, floorRows, appts, orderRows] = await Promise.all([
        reportsApi.getDashboard(),
        attendanceApi.floor(),
        appointmentsApi.list({ from: today, to: addDaysIso(today, 30), limit: 50 }),
        ordersApi.list({ limit: 20 }),
      ])
      setKpis(kpi)
      setFloor(Array.isArray(floorRows) ? floorRows : unwrapList(floorRows))
      setAppointments(unwrapList(appts))
      setOrders(unwrapList(orderRows))
      setError(null)
    } catch (err) {
      setError(err.message || 'Could not load manager dashboard')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  if (loading) return <LoadingState label="Loading your branches…" />

  const ops = kpis?.operations || kpis || {}
  const ready = orders.filter((o) => ['confirmed', 'preparing', 'ready_for_pickup'].includes(o.status))
  const onBreak = floor.filter((s) => s.onBreak)

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-6">
      <section className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-400">Manager</p>
          <h1 className="text-[28px] font-bold text-white">{greeting()}, {user?.name?.split(' ')[0] || 'there'}.</h1>
          <p className="mt-1 text-sm text-slate-500">Assigned branches</p>
        </div>
        <p className="text-sm text-slate-500">{todayLabel()}</p>
      </section>
      {error && <ErrorState message={error} />}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Appointments today', value: ops.appointmentsToday ?? appointments.length, icon: RiCalendarLine },
          { label: 'Staff clocked in', value: floor.length, icon: RiTeamLine },
          { label: 'On break', value: onBreak.length, icon: RiTimeLine },
          { label: 'Orders to release', value: ready.length, icon: RiShoppingBag3Line },
        ].map((card) => (
          <article key={card.label} className="dashboard-card p-5">
            <p className="text-xs text-slate-500">{card.label}</p>
            <p className="mt-3 text-2xl font-bold text-white">{card.value}</p>
          </article>
        ))}
      </section>
      <section className="grid gap-5 xl:grid-cols-2">
        <article className="dashboard-card overflow-hidden">
          <div className="border-b border-slate-800 px-5 py-4"><h2 className="font-semibold text-white">Who is on the floor</h2></div>
          {floor.length === 0 && <p className="px-5 py-6 text-sm text-slate-500">No one is clocked in yet.</p>}
          {floor.map((row) => (
            <div key={row.userId} className="flex items-center justify-between border-b border-slate-800 px-5 py-3 last:border-0">
              <div>
                <p className="text-sm text-slate-200">{row.name}</p>
                <p className="text-xs text-slate-500">{row.branchName} · {row.jobTitle || row.role}</p>
              </div>
              <StatusBadge status={row.onBreak ? 'busy' : 'open'} />
            </div>
          ))}
        </article>
        <article className="dashboard-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
            <h2 className="font-semibold text-white">Upcoming appointments</h2>
            <Button size="sm" variant="ghost" onClick={() => navigate('/app/appointments')}>View all</Button>
          </div>
          {appointments.length === 0 && <p className="px-5 py-6 text-sm text-slate-500">No upcoming appointments in the next 30 days.</p>}
          {appointments.slice(0, 8).map((row) => (
            <button
              key={row.appointment_id}
              type="button"
              className="flex w-full items-center justify-between border-b border-slate-800 px-5 py-3 text-left last:border-0"
              onClick={() => navigate(`/app/appointments/${row.appointment_id}`)}
            >
              <div className="min-w-0">
                <p className="truncate text-sm text-slate-200">{row.customer_name}</p>
                <p className="truncate text-xs text-slate-500">
                  {publicBookingRef(row.appointment_id)} · {formatDate(row.scheduled_date)} {formatTime(row.scheduled_time)} · {row.staff_name || 'Unassigned'}
                </p>
              </div>
              <StatusBadge status={row.status} />
            </button>
          ))}
        </article>
        <article className="dashboard-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
            <h2 className="font-semibold text-white">Release from 3:30pm EAT</h2>
            <Button size="sm" variant="ghost" onClick={() => navigate('/app/orders')}>Orders</Button>
          </div>
          {ready.length === 0 && <p className="px-5 py-6 text-sm text-slate-500">No orders waiting for dispatch.</p>}
          {ready.slice(0, 6).map((row) => (
            <button key={row.order_id} type="button" className="flex w-full items-center justify-between border-b border-slate-800 px-5 py-3 text-left last:border-0" onClick={() => navigate(`/app/orders/${row.order_id}`)}>
              <span className="text-sm text-slate-200">{row.customer_name}</span>
              <StatusBadge status={row.status} />
            </button>
          ))}
        </article>
      </section>
    </div>
  )
}
