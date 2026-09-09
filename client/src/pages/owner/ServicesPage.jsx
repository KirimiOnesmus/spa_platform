import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RiAddLine, RiScissorsLine } from 'react-icons/ri'
import { TableShell, Table } from '../../components/ui/DataTable'
import StatusBadge from '../../components/ui/StatusBadge'
import Button from '../../components/ui/Button'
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

  const cols = [
    { key: 'image', label: '', priority: 'supporting', mobileSlot: 'expand', render: (r) => r.image_url ? <img src={r.image_url} alt="" className="h-10 w-14 rounded-lg object-cover" /> : <span className="h-10 w-14 rounded-lg bg-slate-800 inline-block" /> },
    { key: 'name', label: 'Service', priority: 'primary', mobileSlot: 'title', render: (r) => <span className="font-medium text-slate-200">{r.name}</span> },
    { key: 'price', label: 'Price', priority: 'primary', mobileSlot: 'value', align: 'right', render: (r) => <span className="text-emerald-400">{money(r.base_price)}</span> },
    { key: 'status', label: 'Status', priority: 'primary', mobileSlot: 'status', render: (r) => <StatusBadge status={r.is_active ? 'Active' : 'Inactive'} /> },
    { key: 'duration', label: 'Duration', priority: 'secondary', mobileSlot: 'meta', render: (r) => `${r.duration_minutes} min` },
    { key: 'category', label: 'Category', priority: 'secondary', mobileSlot: 'expand', render: (r) => r.category_name || '—' },
  ]

  if (loading) return <LoadingState label="Loading services…" />

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Services</h1>
          <p className="text-sm text-slate-500 mt-0.5">Open a row to edit. Deactivating hides a service but keeps history.</p>
        </div>
        <Button icon={RiAddLine} onClick={() => navigate('/app/services/new')}>Add Service</Button>
      </div>
      {error && <ErrorState message={error} />}
      <TableShell search={search} onSearch={setSearch}>
        {filtered.length === 0 ? (
          <EmptyState icon={RiScissorsLine} title="No services found." />
        ) : (
          <Table cols={cols} rows={filtered} onRowClick={(r) => navigate(`/app/services/${r.service_id}`)} />
        )}
      </TableShell>
    </div>
  )
}
