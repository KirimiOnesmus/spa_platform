import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  RiAddLine,
  RiAlertLine,
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiBuildingLine,
  RiCheckboxCircleLine,
  RiCloseCircleLine,
  RiEditLine,
  RiEyeLine,
  RiPauseCircleLine,
  RiRefreshLine,
  RiSearchLine,
} from 'react-icons/ri'
import { platformApi } from '../../lib/api'
import './TenantsPage.css'

function fmtDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-KE', { year: 'numeric', month: 'short', day: 'numeric' })
}

function StatusPill({ status }) {
  const value = String(status || 'unknown').toLowerCase()
  return <span className={`tp-status tp-status-${value}`}>{value.replaceAll('_', ' ')}</span>
}

export default function TenantsPage() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [rows, setRows] = useState([])
  const [meta, setMeta] = useState({ total: 0, page: 1, pages: 1, limit: 20 })
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState(null)
  const [busyId, setBusyId] = useState(null)

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300)
    return () => clearTimeout(timer)
  }, [search])

  useEffect(() => {
    setMeta((current) => current.page === 1 ? current : { ...current, page: 1 })
  }, [debouncedSearch, status])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await platformApi.listTenants({
        page: meta.page,
        limit: meta.limit,
        status: status || undefined,
        search: debouncedSearch || undefined,
      })
      const data = Array.isArray(result) ? result : result?.data ?? []
      setRows(Array.isArray(data) ? data : [])
      if (result?.meta) setMeta((current) => ({ ...current, ...result.meta }))
    } catch (loadError) {
      setError(loadError.message ?? 'Failed to load tenants')
    } finally {
      setLoading(false)
    }
  }, [meta.page, meta.limit, status, debouncedSearch])

  useEffect(() => { load() }, [load])

  async function changeStatus(row, nextStatus) {
    if (nextStatus === 'closed') {
      const confirmed = window.confirm(`Close ${row.name}? Owners and staff will be blocked from signing in until the tenant is activated again.`)
      if (!confirmed) return
    }
    const reason = window.prompt(`Reason for changing ${row.name} to ${nextStatus}:`, '')
    if (reason === null) return
    setBusyId(row.tenant_id)
    setError(null)
    try {
      await platformApi.updateTenantStatus(row.tenant_id, { status: nextStatus, reason: reason || undefined })
      await load()
    } catch (updateError) {
      setError(updateError.message ?? 'Failed to update tenant status')
    } finally {
      setBusyId(null)
    }
  }

  const start = meta.total ? ((meta.page - 1) * meta.limit) + 1 : 0
  const end = Math.min(meta.page * meta.limit, meta.total)

  return (
    <main className="tenants-page">
      <header className="tp-header">
        <div>
          <p className="tp-eyebrow">PLATFORM ACCOUNTS</p>
          <h1 className="tp-title">Tenant directory</h1>
          <p className="tp-description">Manage spa businesses, access status, plans, and their platform footprint.</p>
        </div>
        <div className="tp-header-actions">
          <button type="button" className="tp-button tp-button-secondary" onClick={load} disabled={loading}>
            <RiRefreshLine aria-hidden="true" /> <span>{loading ? 'Refreshing' : 'Refresh'}</span>
          </button>
          <button type="button" className="tp-button tp-button-primary" onClick={() => navigate('/platform/tenants/new')}>
            <RiAddLine aria-hidden="true" /> <span>Add tenant</span>
          </button>
        </div>
      </header>

      {error ? (
        <div className="tp-error" role="alert">
          <RiAlertLine aria-hidden="true" /><span>{error}</span>
          <button type="button" onClick={load}>Retry <RiRefreshLine aria-hidden="true" /></button>
        </div>
      ) : null}

      <section className="tp-directory-card" aria-label="Tenant directory">
        <div className="tp-toolbar">
          <div className="tp-toolbar-copy">
            <h2>All tenants</h2>
            <p>{meta.total.toLocaleString('en-KE')} registered on the platform</p>
          </div>
          <div className="tp-filters">
            <label className="tp-search">
              <RiSearchLine aria-hidden="true" />
              <span className="sr-only">Search tenants</span>
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search tenants or owners" />
            </label>
            <label className="tp-select-wrap">
              <span className="sr-only">Filter tenants by status</span>
              <select value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="">All statuses</option>
                <option value="trial">Trial</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="closed">Closed</option>
              </select>
            </label>
          </div>
        </div>

        {rows.length ? (
          <div className="tp-table-scroll">
            <table className="tp-table">
              <thead>
                <tr>
                  <th scope="col">Tenant</th>
                  <th scope="col">Owner</th>
                  <th scope="col">Plan</th>
                  <th scope="col" className="tp-number">Branches</th>
                  <th scope="col" className="tp-number">Users</th>
                  <th scope="col">Created</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.tenant_id}>
                    <td>
                      <div className="tp-tenant-cell">
                        <span className="tp-tenant-icon"><RiBuildingLine aria-hidden="true" /></span>
                        <span className="tp-tenant-copy"><strong>{row.name}</strong><small>/{row.slug}</small></span>
                      </div>
                    </td>
                    <td><span className="tp-owner-name">{row.owner_name || 'Not assigned'}</span><small className="tp-owner-email">{row.owner_email || '—'}</small></td>
                    <td><span className="tp-plan">{row.subscription_plan || 'Unassigned'}</span></td>
                    <td className="tp-number tabular-nums">{Number(row.branch_count || 0).toLocaleString('en-KE')}</td>
                    <td className="tp-number tabular-nums">{Number(row.user_count || 0).toLocaleString('en-KE')}</td>
                    <td className="tp-date tabular-nums">{fmtDate(row.created_at)}</td>
                    <td><StatusPill status={row.status} /></td>
                    <td>
                      <div className="tp-row-actions">
                        <button type="button" aria-label={`View ${row.name}`} title="View tenant" onClick={() => navigate(`/platform/tenants/${row.tenant_id}`)}><RiEyeLine aria-hidden="true" /></button>
                        <button type="button" aria-label={`Edit ${row.name}`} title="Edit tenant" onClick={() => navigate(`/platform/tenants/${row.tenant_id}/edit`)}><RiEditLine aria-hidden="true" /></button>
                        {row.status === 'active' || row.status === 'trial' ? (
                          <button type="button" aria-label={`Suspend ${row.name}`} title="Suspend tenant" disabled={busyId === row.tenant_id} onClick={() => changeStatus(row, 'suspended')}><RiPauseCircleLine aria-hidden="true" /></button>
                        ) : row.status === 'suspended' || row.status === 'closed' ? (
                          <button type="button" aria-label={`Activate ${row.name}`} title="Activate tenant" disabled={busyId === row.tenant_id} onClick={() => changeStatus(row, 'active')}><RiCheckboxCircleLine aria-hidden="true" /></button>
                        ) : null}
                        {row.status !== 'closed' ? (
                          <button type="button" className="tp-close-action" aria-label={`Close ${row.name}`} title="Close tenant" disabled={busyId === row.tenant_id} onClick={() => changeStatus(row, 'closed')}><RiCloseCircleLine aria-hidden="true" /></button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : loading ? (
          <div className="tp-state" aria-live="polite">Loading tenant records…</div>
        ) : (
          <div className="tp-state">
            <span className="tp-empty-icon"><RiBuildingLine aria-hidden="true" /></span>
            <strong>{search || status ? 'No matching tenants' : 'No tenants yet'}</strong>
            <span>{search || status ? 'Adjust the search or status filter and try again.' : 'Add your first tenant to get started.'}</span>
            {!search && !status ? <button type="button" className="tp-button tp-button-primary" onClick={() => navigate('/platform/tenants/new')}><RiAddLine aria-hidden="true" /> Add tenant</button> : null}
          </div>
        )}

        <footer className="tp-table-footer">
          <span>Showing <strong>{start.toLocaleString('en-KE')}–{end.toLocaleString('en-KE')}</strong> of <strong>{meta.total.toLocaleString('en-KE')}</strong></span>
          <div className="tp-pagination">
            <button type="button" aria-label="Previous page" disabled={meta.page <= 1 || loading} onClick={() => setMeta((current) => ({ ...current, page: current.page - 1 }))}><RiArrowLeftSLine aria-hidden="true" /></button>
            <span>Page <strong>{meta.page}</strong> of <strong>{Math.max(1, meta.pages)}</strong></span>
            <button type="button" aria-label="Next page" disabled={meta.page >= meta.pages || loading} onClick={() => setMeta((current) => ({ ...current, page: current.page + 1 }))}><RiArrowRightSLine aria-hidden="true" /></button>
          </div>
        </footer>
      </section>
    </main>
  )
}
