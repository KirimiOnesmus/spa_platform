import { useCallback, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RiAddLine, RiArchiveLine } from 'react-icons/ri'
import { TableShell, Table } from '../../components/ui/DataTable'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import StatusBadge from '../../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { inventoryApi } from '../../lib/api'
import { money } from '../../lib/owner'
import { useServerList } from '../../lib/useServerList'

export default function ProductsPage() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const fetchPage = useCallback((params) => inventoryApi.listProducts({ ...params, activeOnly: false }), [])
  const { rows, loading, error, pagination } = useServerList(fetchPage, { search: search.trim(), activeOnly: false }, (items) => items.map((r) => ({ ...r, id: r.product_id })))
  const cols = [
    { key: 'name', label: 'Product', priority: 'primary', mobileSlot: 'title', render: (r) => <span className="font-medium text-slate-200">{r.name}</span> },
    { key: 'price', label: 'Price', priority: 'primary', mobileSlot: 'value', align: 'right', render: (r) => <span className="text-emerald-400">{money(r.unit_price)}</span> },
    { key: 'status', label: 'Status', priority: 'primary', mobileSlot: 'status', render: (r) => <StatusBadge status={r.is_active ? 'Active' : 'Inactive'} /> },
    { key: 'stock', label: 'Stock', priority: 'secondary', mobileSlot: 'meta', align: 'right', render: (r) => r.quantity ?? 0 },
    { key: 'sku', label: 'SKU', priority: 'supporting', mobileSlot: 'expand', render: (r) => r.sku || '—' },
    { key: 'actions', label: '', priority: 'primary', mobileSlot: 'actions', render: (r) => (
      <Button size="sm" variant="ghost" onClick={() => navigate(`/app/products/${r.product_id}`)}>Edit</Button>
    ) },
  ]

  if (loading) return <LoadingState label="Loading products…" />

  return (
    <div className="space-y-5">
      <PageHeader
        title="Products"
        lede="Retail catalogue. Type or scan the SKU when adding. Stock is managed on Inventory."
        actions={<Button icon={RiAddLine} onClick={() => navigate('/app/products/new')}>Add product</Button>}
      />
      {error && <ErrorState message={error.message || 'Could not load products'} />}
      <TableShell search={search} onSearch={setSearch}>
        {rows.length === 0 ? (
          <EmptyState icon={RiArchiveLine} title="No products yet." />
        ) : (
          <Table cols={cols} rows={rows} pagination={pagination} onRowClick={(r) => navigate(`/app/products/${r.product_id}`)} />
        )}
      </TableShell>
    </div>
  )
}
