import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RiAddLine, RiArchiveLine } from 'react-icons/ri'
import { TableShell, Table } from '../../components/ui/DataTable'
import Button from '../../components/ui/Button'
import StatusBadge from '../../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, inventoryApi } from '../../lib/api'
import { money, unwrapList } from '../../lib/owner'

export default function ProductsPage() {
  const navigate = useNavigate()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')

  const load = useCallback(async () => {
    try {
      const res = await inventoryApi.listProducts({ limit: 100, activeOnly: false })
      setRows(unwrapList(res).map((r) => ({ ...r, id: r.product_id })))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load products')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const filtered = rows.filter((r) => r.name.toLowerCase().includes(search.toLowerCase()) || String(r.sku || '').toLowerCase().includes(search.toLowerCase()))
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
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Products</h1>
          <p className="text-sm text-slate-500 mt-0.5">Retail catalogue. Type or scan the SKU when adding. Stock is managed on Inventory.</p>
        </div>
        <Button icon={RiAddLine} onClick={() => navigate('/app/products/new')}>Add product</Button>
      </div>
      {error && <ErrorState message={error} />}
      <TableShell search={search} onSearch={setSearch}>
        {filtered.length === 0 ? (
          <EmptyState icon={RiArchiveLine} title="No products yet." />
        ) : (
          <Table cols={cols} rows={filtered} onRowClick={(r) => navigate(`/app/products/${r.product_id}`)} />
        )}
      </TableShell>
    </div>
  )
}
