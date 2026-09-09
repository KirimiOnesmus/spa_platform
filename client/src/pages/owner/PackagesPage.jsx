import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RiAddLine, RiGiftLine } from 'react-icons/ri'
import { TableShell, Table } from '../../components/ui/DataTable'
import Button from '../../components/ui/Button'
import StatusBadge from '../../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, catalogueApi } from '../../lib/api'
import { labelize, money, unwrapList } from '../../lib/owner'

export default function PackagesPage() {
  const navigate = useNavigate()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')

  const load = useCallback(async () => {
    try {
      const list = await catalogueApi.list({ limit: 100, activeOnly: false })
      setRows(unwrapList(list).map((r) => ({ ...r, id: r.package_id })))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load packages')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const filtered = rows.filter((r) => r.name.toLowerCase().includes(search.toLowerCase()) || String(r.package_type || '').includes(search.toLowerCase()))
  const cols = [
    { key: 'image', label: '', priority: 'supporting', mobileSlot: 'expand', render: (r) => r.image_url ? <img src={r.image_url} alt="" className="h-10 w-14 rounded-lg object-cover" /> : <span className="h-10 w-14 rounded-lg bg-slate-800 inline-block" /> },
    { key: 'name', label: 'Package', priority: 'primary', mobileSlot: 'title', render: (r) => <span className="font-medium text-slate-200">{r.name}</span> },
    { key: 'price', label: 'Price', priority: 'primary', mobileSlot: 'value', align: 'right', render: (r) => <span className="text-emerald-400">{money(r.price)}</span> },
    { key: 'status', label: 'Status', priority: 'primary', mobileSlot: 'status', render: (r) => <StatusBadge status={r.is_active ? 'Active' : 'Inactive'} /> },
    { key: 'type', label: 'Type', priority: 'secondary', mobileSlot: 'meta', render: (r) => labelize(r.package_type) },
    { key: 'branch', label: 'Branch', priority: 'supporting', mobileSlot: 'expand', render: (r) => r.branch_name || 'All branches' },
    { key: 'public', label: 'Public', priority: 'supporting', mobileSlot: 'expand', render: (r) => r.is_public ? 'Yes' : 'No' },
    { key: 'actions', label: '', priority: 'primary', mobileSlot: 'actions', render: (r) => (
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={() => navigate(`/app/packages/${r.package_id}`)}>Edit</Button>
        {r.is_active && (
          <Button size="sm" variant="danger" onClick={async () => { await catalogueApi.deactivate(r.package_id); load() }}>
            Hide
          </Button>
        )}
      </div>
    ) },
  ]

  if (loading) return <LoadingState label="Loading packages…" />

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Packages</h1>
          <p className="text-sm text-slate-500 mt-0.5">Wedding, ruracio and other bundles. Open a row to edit. The photo appears on the public website.</p>
        </div>
        <Button icon={RiAddLine} onClick={() => navigate('/app/packages/new')}>Add package</Button>
      </div>
      {error && <ErrorState message={error} />}
      <TableShell search={search} onSearch={setSearch}>
        {filtered.length === 0 ? (
          <EmptyState icon={RiGiftLine} title="No packages yet." />
        ) : (
          <Table cols={cols} rows={filtered} onRowClick={(r) => navigate(`/app/packages/${r.package_id}`)} />
        )}
      </TableShell>
    </div>
  )
}
