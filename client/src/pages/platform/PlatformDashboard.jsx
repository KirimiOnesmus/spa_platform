import { useCallback, useEffect, useState } from 'react'
import {
  RiBuildingLine, RiTeamLine, RiAppsLine, RiHeartPulseLine,
  RiCheckboxCircleLine, RiCloseCircleLine, RiAlertLine, RiRefreshLine,
} from 'react-icons/ri'
import { useNavigate } from 'react-router-dom'
import StatCard from '../../components/ui/StatCard'
import StatusBadge from '../../components/ui/StatusBadge'
import Skeleton from '../../components/ui/Skeleton'
import { reportsApi, platformApi } from '../../lib/api'


function fmtRelativeTime(value) {
  if (!value) return '—'
  const then = new Date(value).getTime()
  if (Number.isNaN(then)) return '—'
  const diffMs = Date.now() - then
  const mins = Math.floor(diffMs / 60000)
  if (mins < 1)  return 'just now'
  if (mins < 60) return `${mins} min ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24)  return `${hrs} hr ago`
  const days = Math.floor(hrs / 24)
  return `${days} day${days !== 1 ? 's' : ''} ago`
}

function titleCaseAction(action) {
  if (!action) return 'Activity'
  return action.toLowerCase().split('_').map(w => w[0].toUpperCase() + w.slice(1)).join(' ')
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
  return <div className="px-5 py-8 text-center text-sm text-slate-500">{message}</div>
}

function PlatformDashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading platform dashboard">
      <div className="space-y-2">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-4 w-48" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="w-8 h-8" rounded="rounded-lg" />
            </div>
            <Skeleton className="h-6 w-16" />
          </div>
        ))}
      </div>
      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-8 w-full" />)}
        </div>
      </div>
    </div>
  )
}

export default function PlatformDashboard() {
  const navigate = useNavigate()
  const [tenants, setTenants] = useState([])
  const [health, setHealth]   = useState(null)
  const [audit, setAudit]     = useState([])
  const [apiClientCount, setApiClientCount] = useState(null)

  const [loading, setLoading] = useState(true)
  const [error, setError]     = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [tenantRows, healthData] = await Promise.all([
        reportsApi.getPlatformTenants(),
        platformApi.getDetailedHealth(),
      ])
      setTenants(Array.isArray(tenantRows) ? tenantRows : (tenantRows?.data ?? []))
      setHealth(healthData)

      const [auditResult, apiClientsResult] = await Promise.allSettled([
        platformApi.listAuditLogs({ limit: 6, page: 1 }),
        platformApi.listApiClients(),
      ])

      if (auditResult.status === 'fulfilled') {
        const rows = Array.isArray(auditResult.value)
          ? auditResult.value
          : (auditResult.value?.data ?? [])
        setAudit(rows)
      } else {
        setAudit([])
      }

      if (apiClientsResult.status === 'fulfilled') {
        const rows = Array.isArray(apiClientsResult.value)
          ? apiClientsResult.value
          : (apiClientsResult.value?.data ?? [])
        setApiClientCount(rows.length)
      } else {
        setApiClientCount(null)
      }
    } catch (err) {
      setError(err.message ?? 'Failed to load platform dashboard')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  if (loading) return <PlatformDashboardSkeleton />


  const activeTenants = tenants.filter(t => t.status === 'active').length
  const totalUsers    = tenants.reduce((sum, t) => sum + Number(t.user_count ?? 0), 0)

  const healthChecks = health
    ? [
        { service: 'MySQL', ok: !!health.mysql?.ok, error: health.mysql?.error, latencyMs: health.mysql?.latencyMs },
        { service: 'Redis', ok: !!health.redis?.ok, error: health.redis?.error, latencyMs: health.redis?.latencyMs },
        {
          service: 'Secondary store',
          ok: !!health.secondaryStore?.ok,
          error: health.secondaryStore?.error,
          latencyMs: health.secondaryStore?.latencyMs,
        },
      ]
    : []
  const healthyCount = healthChecks.filter(h => h.ok).length
  const healthPct    = healthChecks.length ? Math.round((healthyCount / healthChecks.length) * 100) : null

  const STATS = [
    { label: 'Active Tenants', value: String(activeTenants), sub: `${tenants.length} total`, accent: 'indigo', icon: RiBuildingLine },
    { label: 'Active Users',   value: totalUsers.toLocaleString('en-KE'), sub: 'All tenants', accent: 'violet', icon: RiTeamLine },
    { label: 'API Clients',    value: apiClientCount != null ? String(apiClientCount) : '—', sub: 'Registered', accent: 'emerald', icon: RiAppsLine },
    { label: 'System Health',  value: healthPct != null ? `${healthPct}%` : '—', sub: 'Core services', accent: healthPct === 100 ? 'emerald' : 'amber', icon: RiHeartPulseLine },
  ]

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-rose-400 mb-1">System Admin</p>
        <h1 className="text-2xl font-bold text-white">Platform Dashboard</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          {new Date().toLocaleDateString('en-KE', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
        </p>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {STATS.map(s => <StatCard key={s.label} {...s} />)}
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
  
        <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
            <h2 className="font-semibold text-white text-sm">Tenant Activity</h2>
            <button
              type="button"
              onClick={() => navigate('/platform/tenants')}
              className="text-xs font-semibold text-indigo-400 hover:text-indigo-300"
            >
              View all
            </button>
          </div>
          {tenants.length === 0 ? (
            <EmptyRow message="No tenants found." />
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800">
                  {['Tenant', 'Branches', 'Users', 'Plan', 'Status'].map(h => (
                    <th key={h} className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-widest text-slate-600">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {tenants.slice(0, 8).map(t => (
                  <tr
                    key={t.tenant_id}
                    className="hover:bg-slate-800/40 transition-colors cursor-pointer"
                    onClick={() => navigate(`/platform/tenants/${t.tenant_id}`)}
                  >
                    <td className="px-5 py-3.5 font-medium text-slate-200">{t.tenant_name}</td>
                    <td className="px-5 py-3.5 text-slate-400">{t.branch_count}</td>
                    <td className="px-5 py-3.5 text-slate-400">{t.user_count}</td>
                    <td className="px-5 py-3.5">
                      <span className="text-xs px-2 py-0.5 bg-slate-800 border border-slate-700 rounded-md text-slate-400 capitalize">
                        {t.subscription_plan}
                      </span>
                    </td>
                    <td className="px-5 py-3.5"><StatusBadge status={t.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>


        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <RiHeartPulseLine className="text-emerald-400" />
              <h2 className="font-semibold text-white text-sm">Service Health</h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/platform/health')}
              className="text-xs font-semibold text-indigo-400 hover:text-indigo-300"
            >
              Details
            </button>
          </div>
          {healthChecks.length === 0 ? (
            <EmptyRow message="Health data unavailable." />
          ) : (
            <div className="divide-y divide-slate-800">
              {healthChecks.map(h => (
                <div key={h.service} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      {h.ok
                        ? <RiCheckboxCircleLine className="text-emerald-400 text-sm shrink-0" />
                        : <RiCloseCircleLine className="text-red-400 text-sm shrink-0" />}
                      <span className="text-sm text-slate-300">{h.service}</span>
                    </div>
                    {!h.ok && h.error && (
                      <p className="text-[11px] text-red-400/80 mt-1 truncate" title={h.error}>{h.error}</p>
                    )}
                  </div>
                  <span className={`text-xs font-mono shrink-0 ${h.ok ? 'text-emerald-400' : 'text-red-400'}`}>
                    {h.ok ? (h.latencyMs != null ? `${Math.round(h.latencyMs)} ms` : 'Active') : 'Unreachable'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <h2 className="font-semibold text-white text-sm">Recent Audit Events</h2>
          <button
            type="button"
            onClick={() => navigate('/platform/audit-logs')}
            className="text-xs font-semibold text-indigo-400 hover:text-indigo-300"
          >
            View all
          </button>
        </div>
        {audit.length === 0 ? (
          <EmptyRow message="No recent audit events." />
        ) : (
          <div className="divide-y divide-slate-800">
            {audit.map(a => (
              <div key={a.audit_id ?? a.id} className="flex items-center gap-4 px-5 py-3.5 hover:bg-slate-800/40 transition-colors">
                <div className="w-7 h-7 bg-amber-500/10 border border-amber-500/20 rounded-lg flex items-center justify-center shrink-0">
                  <RiAlertLine className="text-amber-400 text-xs" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-200">{titleCaseAction(a.action)}</p>
                  <p className="text-xs text-slate-500 truncate">
                    {a.actor_name ?? a.actor_email ?? a.actor_role ?? 'System'} · {a.target_type ?? '—'}{a.target_id ? ` #${a.target_id}` : ''}
                  </p>
                </div>
                <span className="text-xs text-slate-600 shrink-0">{fmtRelativeTime(a.created_at)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
