import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  RiAlertLine, RiCheckLine, RiCloseLine, RiHeartPulseLine,
  RiPulseLine, RiRefreshLine, RiServerLine, RiAppsLine, RiGlobalLine, RiLockLine,
} from 'react-icons/ri'
import { platformApi } from '../../lib/api'
import Button from '../../components/ui/Button'
import Skeleton from '../../components/ui/Skeleton'

const SERVICE_META = {
  mysql: { name: 'MySQL', description: 'Primary application database', icon: RiGlobalLine },
  redis: { name: 'Redis', description: 'Cache, sessions, rate limits and queues', icon: RiServerLine },
  secondaryStore: { name: 'Secondary store', description: 'MongoDB document mirror via store-proxy', icon: RiServerLine },
}

function formatUptime(seconds = 0) {
  const total = Math.max(0, Number(seconds) || 0)
  const days = Math.floor(total / 86400)
  const hours = Math.floor((total % 86400) / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  if (days) return `${days}d ${hours}h ${minutes}m`
  if (hours) return `${hours}h ${minutes}m`
  return `${minutes}m ${Math.floor(total % 60)}s`
}

function formatLatency(value) {
  if (value == null || Number.isNaN(Number(value))) return '—'
  const n = Number(value)
  return `${n < 10 ? n.toFixed(1) : Math.round(n)} ms`
}

function formatChecked(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'medium' })
}

function HealthSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="space-y-2"><Skeleton className="h-3 w-32" /><Skeleton className="h-8 w-72" /><Skeleton className="h-4 w-96" /></div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => <div key={i} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3"><Skeleton className="h-3 w-24" /><Skeleton className="h-7 w-20" /></div>)}
      </div>
      <div className="grid lg:grid-cols-3 gap-4">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4"><Skeleton className="h-6 w-40" /><Skeleton className="h-12 w-full" /><Skeleton className="h-4 w-28" /></div>)}</div>
    </div>
  )
}

function StatusPill({ ok }) {
  return ok ? (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-400"><RiCheckLine /> Healthy</span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-red-500/20 bg-red-500/10 px-2.5 py-1 text-xs font-semibold text-red-400"><RiCloseLine /> Unavailable</span>
  )
}

function Metric({ label, value, sub }) {
  return <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4"><p className="text-[10px] uppercase tracking-widest text-slate-600">{label}</p><p className="text-lg font-bold text-white mt-1">{value}</p>{sub && <p className="text-xs text-slate-500 mt-0.5">{sub}</p>}</div>
}

export default function HealthPage() {
  const [health, setHealth] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [autoRefresh, setAutoRefresh] = useState(true)
  const [error, setError] = useState(null)
  const [lastUpdated, setLastUpdated] = useState(null)

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true)
    else setLoading(true)
    setError(null)
    try {
      const result = await platformApi.getDetailedHealth()
      setHealth(result)
      setLastUpdated(new Date())
    } catch (err) {
      setError(err.message ?? 'Unable to load system health')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => { load() }, [load])
  useEffect(() => {
    if (!autoRefresh) return undefined
    const timer = setInterval(() => load(true), 30000)
    return () => clearInterval(timer)
  }, [autoRefresh, load])

  const services = useMemo(() => Object.entries(SERVICE_META).map(([key, meta]) => ({ key, ...meta, ...(health?.[key] ?? { ok: false }) })), [health])
  const healthy = services.filter(s => s.ok).length
  const healthPercent = services.length ? Math.round((healthy / services.length) * 100) : 0
  const overallOk = health?.status === 'healthy'
  const memory = health?.memory
  const application = health?.application

  if (loading) return <HealthSkeleton />

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold uppercase tracking-widest"><RiHeartPulseLine /> System / Health</div>
          <h1 className="text-2xl font-bold text-white mt-1">System Health</h1>
          <p className="text-sm text-slate-500 mt-1 max-w-2xl">Live operational status of the platform's core services, application process and resource usage.</p>
        </div>
        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-2 text-xs text-slate-400 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 cursor-pointer">
            <input type="checkbox" checked={autoRefresh} onChange={e => setAutoRefresh(e.target.checked)} className="accent-indigo-500" /> Auto-refresh
          </label>
          <Button variant="secondary" icon={RiRefreshLine} onClick={() => load(true)} loading={refreshing}>Refresh</Button>
        </div>
      </div>

      {error && <div className="flex items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300"><RiAlertLine /> {error}</div>}

      <div className={`rounded-2xl border p-5 ${overallOk ? 'border-emerald-500/20 bg-emerald-500/5' : 'border-amber-500/20 bg-amber-500/5'}`}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${overallOk ? 'bg-emerald-500/10 text-emerald-400' : 'bg-amber-500/10 text-amber-400'}`}><RiPulseLine className="text-2xl" /></div>
            <div><p className="text-xs uppercase tracking-widest text-slate-500">Overall status</p><p className="text-xl font-bold text-white mt-0.5">{overallOk ? 'All core systems operational' : 'Platform health is degraded'}</p><p className="text-xs text-slate-500 mt-1">{healthy} of {services.length} monitored services healthy</p></div>
          </div>
          <div className="text-left sm:text-right"><p className="text-3xl font-bold text-white">{healthPercent}%</p><p className="text-xs text-slate-500">service availability</p></div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Metric label="Services" value={`${healthy}/${services.length}`} sub="Healthy checks" />
        <Metric label="Uptime" value={formatUptime(application?.uptimeSeconds)} sub="API process uptime" />
        <Metric label="Memory" value={`${memory?.heapUsedPct ?? 0}%`} sub={`${memory?.heapUsedMb ?? 0} / ${memory?.heapTotalMb ?? 0} MB heap`} />
        <Metric label="Environment" value={application?.environment ?? '—'} sub={`Node ${application?.nodeVersion ?? '—'}`} />
      </div>

      <section>
        <div className="flex items-center justify-between mb-3"><div><h2 className="font-semibold text-white text-sm">Core services</h2><p className="text-xs text-slate-600 mt-0.5">Connectivity checks are performed on every refresh.</p></div><span className="text-xs text-slate-600">{lastUpdated ? `Checked ${lastUpdated.toLocaleTimeString('en-KE')}` : ''}</span></div>
        <div className="grid lg:grid-cols-3 gap-4">
          {services.map(service => {
            const Icon = service.icon
            return <div key={service.key} className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
              <div className="flex items-start justify-between gap-3"><div className="flex items-center gap-3"><div className="w-10 h-10 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center"><Icon className="text-lg text-slate-300" /></div><div><p className="font-semibold text-white text-sm">{service.name}</p><p className="text-xs text-slate-600 mt-0.5">{service.description}</p></div></div><StatusPill ok={service.ok} /></div>
              <div className="grid grid-cols-2 gap-3 mt-5"><Metric label="Latency" value={formatLatency(service.latencyMs)} /><Metric label="Result" value={service.ok ? 'Reachable' : 'Failed'} /></div>
              {service.error && <div className="mt-3 rounded-xl border border-red-500/20 bg-red-500/5 p-3 text-xs text-red-300"><RiAlertLine className="inline mr-1" /> {service.error}</div>}
            </div>
          })}
        </div>
      </section>

      <div className="grid lg:grid-cols-2 gap-5">
        <section className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center gap-2"><RiAppsLine className="text-indigo-400" /><div><h2 className="font-semibold text-white text-sm">Application process</h2><p className="text-xs text-slate-600">Runtime information</p></div></div>
          <div className="p-5 grid grid-cols-2 gap-3"><Metric label="Process ID" value={application?.pid ?? '—'} /><Metric label="Node.js" value={application?.nodeVersion ?? '—'} /><Metric label="Uptime" value={formatUptime(application?.uptimeSeconds)} /><Metric label="Started" value={formatChecked(application?.uptimeStartedAt)} /></div>
        </section>

        <section className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center gap-2"><RiServerLine className="text-violet-400" /><div><h2 className="font-semibold text-white text-sm">Resource usage</h2><p className="text-xs text-slate-600">Current Node.js process memory</p></div></div>
          <div className="p-5 grid grid-cols-2 gap-3"><Metric label="Heap used" value={`${memory?.heapUsedMb ?? 0} MB`} /><Metric label="Heap total" value={`${memory?.heapTotalMb ?? 0} MB`} /><Metric label="Heap usage" value={`${memory?.heapUsedPct ?? 0}%`} /><Metric label="RSS" value={`${memory?.rssMb ?? 0} MB`} /></div>
        </section>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3 text-xs text-slate-500"><RiLockLine className="text-slate-400 shrink-0 mt-0.5" /><span>Health checks report connectivity and application runtime status. A healthy result does not replace infrastructure monitoring, database replication monitoring or external uptime monitoring.</span></div>
    </div>
  )
}
