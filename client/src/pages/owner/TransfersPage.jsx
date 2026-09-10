import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RiAddLine, RiTruckLine } from 'react-icons/ri'
import { TableShell, Table } from '../../components/ui/DataTable'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import StatusBadge from '../../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, inventoryApi } from '../../lib/api'
import { formatDate, unwrapList, useAutoRefresh } from '../../lib/owner'
import { useSession } from '../../stores/session'
import { ROLES } from '../../lib/auth'

const TRANSFER_FILTERS = [
  { id: '', label: 'All' },
  { id: 'draft', label: 'Pending' },
  { id: 'dispatched', label: 'In transit' },
  { id: 'received', label: 'Completed' },
  { id: 'discrepancy_flagged', label: 'Discrepancy' },
]

export default function TransfersPage() {
  const { user } = useSession()
  const navigate = useNavigate()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')

  const load = useCallback(async () => {
    try {
      const list = await inventoryApi.listTransfers({ limit: 100, status: status || undefined })
      setRows(unwrapList(list).map((r) => ({ ...r, id: r.transfer_id })))
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load transfers')
    } finally {
      setLoading(false)
    }
  }, [status])

  useEffect(() => { load() }, [load])
  useAutoRefresh(load, 8000)

  async function advance(row, nextStatus) {
    try {
      await inventoryApi.updateTransferStatus(row.transfer_id, { status: nextStatus })
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update transfer')
    }
  }

  const filtered = rows.filter((r) =>
    String(r.transfer_id).includes(search) || String(r.status).includes(search.toLowerCase()),
  )
  const cols = [
    { key: 'route', label: 'Transfer', priority: 'primary', mobileSlot: 'title', render: (r) => (
      <span className="font-medium text-slate-200">{r.from_branch_name || 'Warehouse'} → {r.to_branch_name}</span>
    ) },
    { key: 'status', label: 'Status', priority: 'primary', mobileSlot: 'status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'date', label: 'Created', priority: 'secondary', mobileSlot: 'meta', render: (r) => formatDate(r.created_at) },
    { key: 'id', label: 'Ref', priority: 'supporting', mobileSlot: 'expand', render: (r) => <span className="font-mono text-xs">{String(r.transfer_id).slice(0, 8)}</span> },
    { key: 'from', label: 'From', priority: 'supporting', mobileSlot: 'expand', render: (r) => r.from_branch_name || 'Warehouse' },
    { key: 'to', label: 'To', priority: 'supporting', mobileSlot: 'expand', render: (r) => r.to_branch_name },
    { key: 'actions', label: '', priority: 'primary', mobileSlot: 'actions', render: (r) => (
      <div className="flex justify-end gap-2">
        {r.status === 'draft' && <Button size="sm" onClick={(e) => { e.stopPropagation(); advance(r, 'dispatched') }}>Dispatch</Button>}
        {r.status === 'dispatched' && user?.role !== ROLES.DISPATCH && <Button size="sm" onClick={(e) => { e.stopPropagation(); advance(r, 'received') }}>Receive</Button>}
      </div>
    ) },
  ]

  if (loading) return <LoadingState label="Loading transfers…" />

  return (
    <div className="space-y-5">
      <PageHeader
        title={user?.role === ROLES.DISPATCH ? 'My transfers' : 'Transfers'}
        lede={
          user?.role === ROLES.DISPATCH
            ? 'Scan products, dispatch stock, and follow each transfer through to the destination branch.'
            : 'Send stock from your branch to any other branch in this business.'
        }
        actions={<Button icon={RiAddLine} onClick={() => navigate('/app/transfers/new')}>New transfer</Button>}
      />
      {error && <ErrorState message={error} />}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Transfer status">
        {TRANSFER_FILTERS.map((tab) => (
          <button
            key={tab.id || 'all'}
            type="button"
            role="tab"
            aria-selected={status === tab.id}
            onClick={() => setStatus(tab.id)}
            className={`min-h-11 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${status === tab.id ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-slate-200'}`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <TableShell search={search} onSearch={setSearch}>
        {filtered.length === 0 ? <EmptyState icon={RiTruckLine} title="No transfers yet." /> : <Table cols={cols} rows={filtered} />}
      </TableShell>
    </div>
  )
}
