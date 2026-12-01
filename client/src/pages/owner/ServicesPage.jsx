import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RiAddLine, RiScissorsLine } from 'react-icons/ri'
import { TableShell } from '../../components/ui/DataTable'
import StatusBadge from '../../components/ui/StatusBadge'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, servicesApi } from '../../lib/api'
import { money, unwrapList } from '../../lib/owner'

export default function ServicesPage() {
  const navigate = useNavigate()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')

  const load = useCallback(async () => {
    try {
      const list = await servicesApi.list({ limit: 100, activeOnly: false })
      setRows(unwrapList(list).map((r) => ({ ...r, id: r.service_id })))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load services')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return rows
    return rows.filter((r) => [r.name, r.category_name].some((v) => String(v || '').toLowerCase().includes(q)))
  }, [rows, search])

  if (loading) return <LoadingState label="Loading services…" />

  return (
    <div className="space-y-5">
      <PageHeader
        title="Services"
        lede="Open a row to edit. Deactivating hides a service but keeps history."
        actions={<Button icon={RiAddLine} onClick={() => navigate('/app/services/new')}>Add service</Button>}
      />
      {error && <ErrorState message={error} />}
      <TableShell search={search} onSearch={setSearch}>
        {filtered.length === 0 ? (
          <EmptyState icon={RiScissorsLine} title="No services found." />
        ) : (
          <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2 md:p-5">
            {filtered.map((service) => (
              <button
                key={service.service_id}
                type="button"
                onClick={() => navigate(`/app/services/${service.service_id}`)}
                className="group overflow-hidden rounded-xl border border-slate-800 bg-slate-900 text-left transition-colors hover:border-slate-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
              >
                <div className="flex min-h-28 items-center gap-4 border-b border-slate-800 bg-slate-950/30 p-4">
                  {service.image_url ? (
                    <img src={service.image_url} alt="" className="h-20 w-24 shrink-0 rounded-lg object-cover" />
                  ) : (
                    <span className="grid h-20 w-24 shrink-0 place-items-center rounded-lg border border-slate-800 bg-slate-950 text-slate-500">
                      <RiScissorsLine className="text-xl" aria-hidden="true" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <span className="inline-flex max-w-full truncate rounded-full border border-slate-700 bg-slate-800 px-2.5 py-1 text-[10px] font-semibold text-slate-400">
                      {service.category_name || 'Treatment'}
                    </span>
                    <h2 className="mt-2 truncate font-display text-xl font-semibold text-white group-hover:text-emerald-300">{service.name}</h2>
                  </div>
                  <StatusBadge status={service.is_active ? 'Active' : 'Inactive'} />
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="text-xs text-slate-500">{service.duration_minutes} min</span>
                  <span className="tabular-nums text-sm font-semibold text-slate-200">{money(service.base_price)}</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </TableShell>
    </div>
  )
}
