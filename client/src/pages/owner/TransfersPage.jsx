import { useCallback, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RiAddLine, RiTruckLine } from 'react-icons/ri'
import { TableShell, Table } from '../../components/ui/DataTable'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import StatusBadge from '../../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { inventoryApi } from '../../lib/api'
import { formatDate, useAutoRefresh } from '../../lib/owner'
import { useSession } from '../../stores/session'
import { ROLES } from '../../lib/auth'
import { useServerList } from '../../lib/useServerList'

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
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const fetchPage = useCallback((params) => inventoryApi.listTransfers(params), [])
  const { rows, loading, error, pagination, reload: load } = useServerList(
    fetchPage,
    { status: status || undefined, search: search.trim() },
    (items) => items.map((r) => ({ ...r, id: r.transfer_id })),
  )
  useAutoRefresh(load, 8000)

  const filtered = rows
  const cols = [
    { key: 'route', label: 'Transfer', priority: 'primary', mobileSlot: 'title', render: (r) => (
      <span className="font-medium text-slate-200">{r.from_branch_name || 'Warehouse'} → {r.to_branch_name}</span>
    ) },
    { key: 'status', label: 'Status', priority: 'primary', mobileSlot: 'status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'items', label: 'What is moving', priority: 'secondary', mobileSlot: 'expand', render: (r) => (
      <div className="max-w-sm">
        <p className="text-sm text-slate-300">{r.item_summary || 'No products in manifest'}</p>
        <p className="mt-1 text-xs text-slate-500">{r.line_count || 0} products · {r.item_count || 0} units</p>
      </div>
    ) },
    { key: 'date', label: 'Created', priority: 'secondary', mobileSlot: 'meta', render: (r) => formatDate(r.created_at) },
    { key: 'id', label: 'Ref', priority: 'supporting', mobileSlot: 'expand', render: (r) => <span className="font-mono text-xs">{String(r.transfer_id).slice(0, 8)}</span> },
    { key: 'from', label: 'From', priority: 'supporting', mobileSlot: 'expand', render: (r) => r.from_branch_name || 'Warehouse' },
    { key: 'to', label: 'To', priority: 'supporting', mobileSlot: 'expand', render: (r) => r.to_branch_name },
    { key: 'actions', label: '', priority: 'primary', mobileSlot: 'actions', render: () => (
      <div className="flex justify-end"><Button size="sm" variant="secondary">Review</Button></div>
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
          : 'Track the product manifest, branch route, dispatch verification, and receipt reconciliation.'
        }
        actions={<Button icon={RiAddLine} onClick={() => navigate('/app/transfers/new')}>New transfer</Button>}
      />
      {error && <ErrorState message={error.message || 'Could not load transfers'} />}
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
        {filtered.length === 0 ? <EmptyState icon={RiTruckLine} title="No transfers yet." /> : <Table cols={cols} rows={filtered} pagination={pagination} onRowClick={(row) => navigate(`/app/transfers/${row.transfer_id}`)} />}
      </TableShell>
    </div>
  )
}
