import { useCallback, useEffect, useState } from 'react'
import {
  RiBarChartLine,
  RiCalendarLine,
  RiDownloadLine,
  RiMoneyDollarCircleLine,
  RiShoppingCartLine,
  RiUserLine,
} from 'react-icons/ri'
import Button from '../../components/ui/Button'
import { Select } from '../../components/ui/FormField'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, branchesApi, downloadCsv, reportsApi } from '../../lib/api'
import { money, todayIso, unwrapList, useAutoRefresh } from '../../lib/owner'

function daysAgo(n) {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return d.toISOString().slice(0, 10)
}

export default function AnalyticsPage() {
  const [kpis, setKpis] = useState(null)
  const [trend, setTrend] = useState([])
  const [services, setServices] = useState([])
  const [branches, setBranches] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [branchId, setBranchId] = useState('')
  const [from, setFrom] = useState(daysAgo(180))
  const [to, setTo] = useState(todayIso())

  const load = useCallback(async () => {
    try {
      const params = { from, to, branchId: branchId || undefined }
      const [dash, revenue, byService, branchRes] = await Promise.all([
        reportsApi.getDashboard({ branchId: branchId || undefined }),
        reportsApi.getRevenueTrend({ ...params, granularity: 'monthly' }),
        reportsApi.getRevenueByService(params),
        branchesApi.list({ limit: 100 }),
      ])
      setKpis(dash)
      setTrend(Array.isArray(revenue) ? revenue : revenue?.data ?? [])
      setServices(Array.isArray(byService) ? byService : byService?.data ?? [])
      setBranches(unwrapList(branchRes))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load analytics')
    } finally {
      setLoading(false)
    }
  }, [branchId, from, to])

  useEffect(() => { load() }, [load])
  useAutoRefresh(load, 15000)

  const maxRevenue = Math.max(...trend.map((d) => Number(d.revenue || 0)), 1)

  if (loading && !kpis) return <LoadingState label="Loading analytics…" />

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-xl font-bold text-white">Analytics</h1>
          <p className="text-sm text-slate-500 mt-0.5">Live tenant performance. Auto-refreshes while this page is open.</p>
        </div>
        <Button variant="secondary" icon={RiDownloadLine} onClick={() => downloadCsv('/reports/revenue/trend', { from, to, branchId: branchId || undefined, granularity: 'monthly' }, 'revenue-trend')}>Download report</Button>
      </div>
      {error && <ErrorState message={error} />}
      <div className="flex flex-wrap gap-3">
        <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
          <option value="">All branches</option>
          {branches.map((b) => <option key={b.branch_id} value={b.branch_id}>{b.name}</option>)}
        </Select>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-slate-200" />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-slate-200" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="This month" value={money(kpis?.thisMonth?.revenue)} sub={kpis?.thisMonth?.revenueGrowth != null ? `${kpis.thisMonth.revenueGrowth}% vs last month` : 'Revenue'} icon={RiMoneyDollarCircleLine} color="text-emerald-400" />
        <Stat label="Today's bookings" value={kpis?.today?.appointments?.total ?? 0} sub="Appointments today" icon={RiCalendarLine} color="text-indigo-400" />
        <Stat label="Open orders" value={kpis?.operations?.pendingOrders ?? 0} sub="In progress" icon={RiShoppingCartLine} color="text-violet-400" />
        <Stat label="Avg rating" value={kpis?.quality?.avgRating ?? '—'} sub="This month" icon={RiUserLine} color="text-amber-400" />
      </div>
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
        <h2 className="font-semibold text-white mb-1">Revenue trend</h2>
        <p className="text-xs text-slate-500 mb-4">Confirmed payments in the selected range</p>
        <div className="space-y-2">
          {trend.map((d) => {
            const pct = Math.round((Number(d.revenue) / maxRevenue) * 100)
            return (
              <div key={d.period} className="flex items-center gap-3">
                <span className="text-xs text-slate-500 w-20">{d.period}</span>
                <div className="flex-1 bg-slate-800 rounded-full h-5 overflow-hidden">
                  <div className="h-full bg-indigo-600 rounded-full flex items-center justify-end pr-2" style={{ width: `${Math.max(pct, 8)}%` }}>
                    <span className="text-xs text-white font-mono">{money(d.revenue)}</span>
                  </div>
                </div>
              </div>
            )
          })}
          {trend.length === 0 && <p className="text-sm text-slate-500">No revenue in this range.</p>}
        </div>
      </div>
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center gap-2">
          <RiBarChartLine className="text-indigo-400" />
          <h2 className="font-semibold text-white">Top services</h2>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-800">
              <th className="text-left px-5 py-3 text-xs uppercase tracking-widest text-slate-600">Service</th>
              <th className="text-right px-5 py-3 text-xs uppercase tracking-widest text-slate-600">Bookings</th>
              <th className="text-right px-5 py-3 text-xs uppercase tracking-widest text-slate-600">Revenue</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {services.slice(0, 8).map((s, i) => (
              <tr key={s.service_id || s.service_name || i}>
                <td className="px-5 py-3.5 text-slate-200">{s.service_name}</td>
                <td className="px-5 py-3.5 text-right text-slate-400">{s.appointment_count ?? s.booking_count ?? '—'}</td>
                <td className="px-5 py-3.5 text-right text-emerald-400">{money(s.total_revenue ?? s.revenue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Stat({ label, value, sub, icon: Icon, color }) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
      <div className="w-8 h-8 rounded-lg flex items-center justify-center mb-3 bg-slate-800">
        <Icon className={`text-lg ${color}`} />
      </div>
      <p className="text-xl font-bold text-white">{value}</p>
      <p className="text-xs text-slate-500 mt-0.5">{label}</p>
      <p className="text-xs text-slate-600 mt-0.5">{sub}</p>
    </div>
  )
}
