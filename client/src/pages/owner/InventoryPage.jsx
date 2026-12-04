import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RiAlertLine, RiArchiveLine } from 'react-icons/ri'
import { TableShell, Table } from '../../components/ui/DataTable'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import StatusBadge from '../../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { Select } from '../../components/ui/FormField'
import { branchesApi, inventoryApi } from '../../lib/api'
import { unwrapList } from '../../lib/owner'
import { useServerList } from '../../lib/useServerList'

export default function InventoryPage() {
  const navigate = useNavigate()
  const [branches, setBranches] = useState([])
  const [search, setSearch] = useState('')
  const [branchId, setBranchId] = useState('')

  const fetchPage = useCallback((params) => inventoryApi.listProducts({ ...params, search: search.trim() || undefined, branchId: branchId || undefined, activeOnly: true }), [search, branchId])
  const { rows, loading, error, pagination, meta } = useServerList(
    fetchPage,
    { search: search.trim(), branchId: branchId || undefined, activeOnly: true },
    (items) => items.map((r) => ({ ...r, id: r.product_id })),
  )

  useEffect(() => {
    branchesApi.list({ limit: 100 }).then((branchRes) => setBranches(unwrapList(branchRes)))
  }, [])

  const lowCount = Number(meta.summary?.lowStock ?? 0)
  const cols = [
    { key: 'product', label: 'Product', priority: 'primary', mobileSlot: 'title', render: (r) => <span className="font-medium text-slate-200">{r.name}</span> },
    { key: 'available', label: 'Stock', priority: 'primary', mobileSlot: 'value', align: 'right', render: (r) => (
        <div className="flex items-center gap-2 justify-end">
          <span className={`font-mono font-semibold ${Number(r.quantity) <= Number(r.low_stock_threshold) ? 'text-amber-400' : 'text-slate-300'}`}>{r.quantity ?? 0}</span>
          {Number(r.quantity) <= Number(r.low_stock_threshold) && <RiAlertLine className="text-amber-400 text-xs" />}
        </div>
      ),
    },
    { key: 'low', label: 'Status', priority: 'primary', mobileSlot: 'status', render: (r) => <StatusBadge status={Number(r.quantity) <= Number(r.low_stock_threshold) ? 'Low' : 'Active'} /> },
    { key: 'sku', label: 'SKU', priority: 'supporting', mobileSlot: 'expand', render: (r) => r.sku || '—' },
    { key: 'threshold', label: 'Min stock', priority: 'secondary', mobileSlot: 'meta', render: (r) => <span className="text-slate-500 font-mono">{r.low_stock_threshold}</span> },
    { key: 'actions', label: '', priority: 'primary', mobileSlot: 'actions', render: (r) => <Button size="sm" onClick={(e) => { e.stopPropagation(); navigate(`/app/inventory/${r.product_id}/adjust`) }}>Adjust</Button> },
  ]

  if (loading) return <LoadingState label="Loading inventory…" />

  return (
    <div className="space-y-5">
      <PageHeader
        title="Inventory"
        lede={
          <>
            {meta.total} products tracked
            {lowCount > 0 && <span className="text-amber-400 ml-2">· {lowCount} low stock</span>}
          </>
        }
        actions={(
          <>
            <Button variant="secondary" onClick={() => navigate('/app/transfers/new')}>Transfer Stock</Button>
            <Button onClick={() => rows[0] && navigate(`/app/inventory/${rows[0].product_id}/adjust`)}>Stock adjustment</Button>
          </>
        )}
      />
      {error && <ErrorState message={error.message || error} />}
      <div className="max-w-xs"><Select aria-label="Inventory branch" value={branchId} onChange={(e) => setBranchId(e.target.value)}><option value="">All branch stock</option>{branches.map((b) => <option key={b.branch_id} value={b.branch_id}>{b.name}</option>)}</Select></div>
      <TableShell search={search} onSearch={setSearch}>
        {rows.length === 0 ? <EmptyState icon={RiArchiveLine} title="No inventory found." /> : <Table cols={cols} rows={rows} pagination={pagination} />}
      </TableShell>
    </div>
  )
}
