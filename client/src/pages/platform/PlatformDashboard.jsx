import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  RiAlertLine,
  RiArrowRightLine,
  RiBuildingLine,
  RiCheckboxCircleLine,
  RiCloseCircleLine,
  RiHeartPulseLine,
  RiRefreshLine,
  RiTeamLine,
  RiAppsLine,
  RiAddLine,
} from 'react-icons/ri'
import { Link, useNavigate } from 'react-router-dom'
import Skeleton from '../../components/ui/Skeleton'
import { reportsApi, platformApi } from '../../lib/api'
import './PlatformDashboard.css'

function fmtRelativeTime(value) {
  if (!value) return '—'
  const then = new Date(value).getTime()
  if (Number.isNaN(then)) return '—'
  const mins = Math.floor((Date.now() - then) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs} hr ago`
  const days = Math.floor(hrs / 24)
  return `${days} day${days !== 1 ? 's' : ''} ago`
}

function titleCaseAction(action) {
  if (!action) return 'Activity'
  return action.toLowerCase().split('_').map((word) => word[0].toUpperCase() + word.slice(1)).join(' ')
}

function resultRows(result) {
  if (Array.isArray(result)) return result
  if (Array.isArray(result?.data)) return result.data
  if (Array.isArray(result?.data?.rows)) return result.data.rows
  return []
}

function ErrorBanner({ message, onRetry }) {
  return (
    <div className="pd-error" role="alert">
      <span className="pd-error-copy"><RiAlertLine aria-hidden="true" />{message}</span>
      {onRetry ? (
        <button type="button" className="pd-text-action" onClick={onRetry}>
          <RiRefreshLine aria-hidden="true" /> Retry
        </button>
      ) : null}
    </div>
  )
}

function DashboardSkeleton() {
  return (
    <div className="platform-dashboard pd-loading" aria-busy="true" aria-label="Loading platform dashboard">
      <div className="pd-header">
        <Skeleton className="h-3 w-36" />
        <Skeleton className="mt-3 h-9 w-72" />
        <Skeleton className="mt-2 h-4 w-64" />
      </div>
      <div className="pd-stat-grid">
        {Array.from({ length: 4 }, (_, index) => (
          <div className="pd-card pd-stat-card" key={index}>
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-4 h-8 w-20" />
            <Skeleton className="mt-2 h-3 w-28" />
          </div>
        ))}
      </div>
      <div className="pd-main-grid">
        <div className="pd-card pd-chart-card"><Skeleton className="h-5 w-44" /><Skeleton className="mt-8 h-32 w-full" /></div>
        <div className="pd-card pd-health-card"><Skeleton className="h-5 w-40" /><Skeleton className="mt-8 h-28 w-full" /></div>
      </div>
      <div className="pd-card"><Skeleton className="h-5 w-48" /><Skeleton className="mt-5 h-44 w-full" /></div>
    </div>
  )
}

function MetricCard({ label, value, detail, icon: Icon, tone = 'default' }) {
  return (
    <article className="pd-card pd-stat-card">
      <div className="pd-stat-topline">
        <p className="pd-section-label">{label}</p>
        <span className={`pd-stat-icon pd-tone-${tone}`}><Icon aria-hidden="true" /></span>
      </div>
      <p className="pd-stat-value tabular-nums">{value}</p>
      <p className="pd-stat-detail">{detail}</p>
    </article>
  )
}

function StatusPill({ status }) {
  const normalized = String(status || 'unknown').toLowerCase()
  return <span className={`pd-status pd-status-${normalized}`}>{normalized.replaceAll('_', ' ')}</span>
}

function TenantFootprint({ tenants, onTenantSelect }) {
  const topTenants = useMemo(
    () => [...tenants]
      .sort((left, right) => Number(right.user_count || 0) - Number(left.user_count || 0))
      .slice(0, 6),
    [tenants],
  )
  const maxUsers = Math.max(1, ...topTenants.map((tenant) => Number(tenant.user_count || 0)))

  return (
    <section className="pd-card pd-chart-card" aria-labelledby="pd-footprint-title">
      <div className="pd-card-heading">
        <div>
          <p className="pd-section-label">TENANT OVERVIEW</p>
          <h2 id="pd-footprint-title" className="pd-card-title">Tenant footprint</h2>
          <p className="pd-card-description">Active users across the largest tenant teams.</p>
        </div>
        <Link className="pd-icon-action" to="/platform/tenants" aria-label="View all tenants" title="View all tenants">
          <RiArrowRightLine aria-hidden="true" />
        </Link>
      </div>

      {topTenants.length ? (
        <div className="pd-chart-list" aria-label="Active users by tenant">
          {topTenants.map((tenant) => {
            const users = Number(tenant.user_count || 0)
            const width = users ? Math.max(4, (users / maxUsers) * 100) : 0
            return (
              <button className="pd-chart-row" key={tenant.tenant_id} type="button" onClick={() => onTenantSelect(tenant.tenant_id)} aria-label={`${tenant.tenant_name}: ${users.toLocaleString('en-KE')} active users. Open tenant details.`}>
                <div className="pd-chart-label">
                  <span className="pd-chart-tenant">{tenant.tenant_name}</span>
                  <span className="pd-chart-value tabular-nums">{users.toLocaleString('en-KE')}</span>
                </div>
                <div className="pd-chart-track" aria-hidden="true">
                  <span className="pd-chart-bar" style={{ width: `${width}%` }} />
                </div>
              </button>
            )
          })}
        </div>
      ) : (
        <div className="pd-empty">Tenant data will appear here once a tenant is added.</div>
      )}
    </section>
  )
}

function ServiceHealth({ healthChecks, healthPct, onDetails }) {
  const healthyCount = healthChecks.filter((service) => service.ok).length

  return (
    <section className="pd-card pd-health-card" aria-labelledby="pd-health-title">
      <div className="pd-card-heading">
        <div>
          <p className="pd-section-label">LIVE STATUS</p>
          <h2 id="pd-health-title" className="pd-card-title">System health</h2>
        </div>
        <span className={`pd-health-score ${healthPct === 100 ? 'is-healthy' : 'is-warning'}`}>
          {healthPct == null ? '—' : `${healthPct}%`}
        </span>
      </div>

      <div className="pd-health-summary">
        <span className={`pd-health-meter ${healthPct === 100 ? 'is-healthy' : 'is-warning'}`}>
          <span style={{ width: `${healthPct ?? 0}%` }} />
        </span>
        <span className="pd-health-caption">
          {healthChecks.length ? `${healthyCount} of ${healthChecks.length} services available` : 'Health data unavailable'}
        </span>
      </div>

      <ul className="pd-service-list">
        {healthChecks.map((service) => (
          <li className="pd-service-row" key={service.service}>
            <span className="pd-service-name">
              {service.ok
                ? <RiCheckboxCircleLine className="pd-service-icon is-healthy" aria-hidden="true" />
                : <RiCloseCircleLine className="pd-service-icon is-down" aria-hidden="true" />}
              {service.service}
            </span>
            <span className={`pd-service-latency tabular-nums ${service.ok ? 'is-healthy' : 'is-down'}`}>
              {service.ok
                ? service.latencyMs != null ? `${Math.round(service.latencyMs)} ms` : 'Available'
                : 'Unavailable'}
            </span>
          </li>
        ))}
      </ul>

      <button type="button" className="pd-inline-link" onClick={onDetails}>
        Service details <RiArrowRightLine aria-hidden="true" />
      </button>
    </section>
  )
}

function TenantPortfolio({ tenants }) {
  return (
    <section className="pd-card pd-portfolio-card" aria-labelledby="pd-portfolio-title">
      <div className="pd-card-heading">
        <div>
          <p className="pd-section-label">PLATFORM ACCOUNTS</p>
          <h2 id="pd-portfolio-title" className="pd-card-title">Tenant portfolio</h2>
        </div>
        <Link className="pd-inline-link" to="/platform/tenants">All tenants <RiArrowRightLine aria-hidden="true" /></Link>
      </div>

      {tenants.length ? (
        <div className="pd-table-scroll">
          <table className="pd-table">
            <thead>
              <tr>
                <th scope="col">Tenant</th>
                <th scope="col">Plan</th>
                <th scope="col" className="pd-number-cell">Users</th>
                <th scope="col" className="pd-number-cell">Branches</th>
                <th scope="col" className="pd-number-cell">Appointments</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {tenants.slice(0, 8).map((tenant) => (
                <tr key={tenant.tenant_id}>
                  <td>
                    <Link className="pd-tenant-link" to={`/platform/tenants/${tenant.tenant_id}`}>
                      <span className="pd-tenant-mark"><RiBuildingLine aria-hidden="true" /></span>
                      <span className="pd-tenant-name">{tenant.tenant_name}</span>
                    </Link>
                  </td>
                  <td><span className="pd-plan">{tenant.subscription_plan || 'Unassigned'}</span></td>
                  <td className="pd-number-cell tabular-nums">{Number(tenant.user_count || 0).toLocaleString('en-KE')}</td>
                  <td className="pd-number-cell tabular-nums">{Number(tenant.branch_count || 0).toLocaleString('en-KE')}</td>
                  <td className="pd-number-cell tabular-nums">{Number(tenant.appointment_count || 0).toLocaleString('en-KE')}</td>
                  <td><StatusPill status={tenant.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="pd-empty">No tenants yet. Provision a tenant to begin.</div>
      )}
    </section>
  )
}

function RecentAudit({ audit, onViewAll }) {
  return (
    <section className="pd-card pd-audit-card" aria-labelledby="pd-audit-title">
      <div className="pd-card-heading">
        <div>
          <p className="pd-section-label">PLATFORM ACTIVITY</p>
          <h2 id="pd-audit-title" className="pd-card-title">Recent audit events</h2>
        </div>
        <button type="button" className="pd-inline-link" onClick={onViewAll}>
          View all <RiArrowRightLine aria-hidden="true" />
        </button>
      </div>

      {audit.length ? (
        <ul className="pd-audit-list">
          {audit.slice(0, 6).map((event) => (
            <li className="pd-audit-row" key={event.audit_id ?? event.id}>
              <span className="pd-audit-icon"><RiAlertLine aria-hidden="true" /></span>
              <span className="pd-audit-copy">
                <span className="pd-audit-title">{titleCaseAction(event.action)}</span>
                <span className="pd-audit-meta">
                  {event.actor_name ?? event.actor_email ?? event.actor_role ?? 'System'}
                  <span aria-hidden="true"> · </span>
                  {event.target_type ?? '—'}{event.target_id ? ` #${event.target_id}` : ''}
                </span>
              </span>
              <time className="pd-audit-time tabular-nums" dateTime={event.created_at || undefined}>
                {fmtRelativeTime(event.created_at)}
              </time>
            </li>
          ))}
        </ul>
      ) : (
        <div className="pd-empty">No recent audit events.</div>
      )}
    </section>
  )
}

export default function PlatformDashboard() {
  const navigate = useNavigate()
  const [tenants, setTenants] = useState([])
  const [health, setHealth] = useState(null)
  const [audit, setAudit] = useState([])
  const [apiClientCount, setApiClientCount] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [tenantResult, healthData] = await Promise.all([
        reportsApi.getPlatformTenants(),
        platformApi.getDetailedHealth(),
      ])
      setTenants(resultRows(tenantResult))
      setHealth(healthData)

      const [auditResult, apiClientsResult] = await Promise.allSettled([
        platformApi.listAuditLogs({ limit: 6, page: 1 }),
        platformApi.listApiClients(),
      ])
      setAudit(auditResult.status === 'fulfilled' ? resultRows(auditResult.value) : [])
      setApiClientCount(apiClientsResult.status === 'fulfilled' ? resultRows(apiClientsResult.value).length : null)
    } catch (loadError) {
      setError(loadError.message ?? 'Failed to load platform dashboard')
    } finally {
      setLoading(false)
    }
  }, [])

  // Fetch dashboard data asynchronously when the page opens.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load() }, [load])

  const activeTenants = tenants.filter((tenant) => tenant.status === 'active').length
  const totalUsers = tenants.reduce((sum, tenant) => sum + Number(tenant.user_count ?? 0), 0)
  const healthChecks = health
    ? [
        { service: 'PostgreSQL', ...health.postgres },
        { service: 'Redis', ...health.redis },
        { service: 'Secondary store', ...health.secondaryStore },
      ]
    : []
  const healthyCount = healthChecks.filter((service) => service.ok).length
  const healthPct = healthChecks.length ? Math.round((healthyCount / healthChecks.length) * 100) : null

  if (loading) return <DashboardSkeleton />

  return (
    <main className="platform-dashboard">
      <header className="pd-header">
        <div>
          <p className="pd-eyebrow">SUPERADMIN WORKSPACE</p>
          <h1 className="pd-page-title">Platform overview</h1>
          <p className="pd-page-description">
            A clear view of tenants, platform activity and service health.
          </p>
        </div>
        <div className="pd-header-actions">
          <button type="button" className="pd-button pd-button-secondary" onClick={load} disabled={loading}>
            <RiRefreshLine aria-hidden="true" /> Refresh
          </button>
          <button type="button" className="pd-button pd-button-primary" onClick={() => navigate('/platform/tenants/new')}>
            <RiAddLine aria-hidden="true" /> Provision tenant
          </button>
        </div>
      </header>

      {error ? <ErrorBanner message={error} onRetry={load} /> : null}

      <section className="pd-stat-grid" aria-label="Platform summary">
        <MetricCard label="Active tenants" value={activeTenants.toLocaleString('en-KE')} detail={`${tenants.length.toLocaleString('en-KE')} total tenants`} icon={RiBuildingLine} />
        <MetricCard label="Active users" value={totalUsers.toLocaleString('en-KE')} detail="Across all tenants" icon={RiTeamLine} tone="sage" />
        <MetricCard label="API clients" value={apiClientCount == null ? '—' : apiClientCount.toLocaleString('en-KE')} detail="Registered integrations" icon={RiAppsLine} tone="blue" />
        <MetricCard label="System health" value={healthPct == null ? '—' : `${healthPct}%`} detail={healthPct === 100 ? 'All core services available' : 'Core service availability'} icon={RiHeartPulseLine} tone={healthPct === 100 ? 'sage' : 'amber'} />
      </section>

      <div className="pd-main-grid">
        <TenantFootprint tenants={tenants} onTenantSelect={(tenantId) => navigate(`/platform/tenants/${tenantId}`)} />
        <ServiceHealth
          healthChecks={healthChecks}
          healthPct={healthPct}
          onDetails={() => navigate('/platform/health')}
        />
      </div>

      <TenantPortfolio tenants={tenants} />
      <RecentAudit audit={audit} onViewAll={() => navigate('/platform/audit-logs')} />
    </main>
  )
}
