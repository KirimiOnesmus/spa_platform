import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RiAddLine, RiArchiveLine, RiPercentLine } from 'react-icons/ri'
import { TableShell, Table } from '../../components/ui/DataTable'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import StatusBadge from '../../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { Select } from '../../components/ui/FormField'
import { branchesApi, inventoryApi } from '../../lib/api'
import { money, unwrapList } from '../../lib/owner'
import { useServerList } from '../../lib/useServerList'
import { useSession } from '../../stores/session'
import { ROLES } from '../../lib/auth'

export default function ProductsPage() {
  const navigate = useNavigate()
  const { user } = useSession()
  const canPromote = [ROLES.OWNER, ROLES.SYSTEM_ADMIN].includes(user?.role)
  const [search, setSearch] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [stockStatus, setStockStatus] = useState('')
  const [categories, setCategories] = useState([])
  const [branches, setBranches] = useState([])
  const [branchId, setBranchId] = useState('')
  useEffect(() => {
    inventoryApi.listCategories().then((rows) => setCategories(unwrapList(rows))).catch(() => {})
    branchesApi.list({ limit: 100 }).then((result) => { const list = unwrapList(result); setBranches(list); if (list[0]) setBranchId(list[0].branch_id) }).catch(() => {})
  }, [])
  const fetchPage = useCallback((params) => inventoryApi.listProducts({ ...params, activeOnly: false }), [])
  const { rows, loading, error, pagination } = useServerList(fetchPage, { search: search.trim(), activeOnly: false, categoryId: categoryId || undefined, stockStatus: stockStatus || undefined, branchId: branchId || undefined }, (items) => items.map((r) => ({ ...r, id: r.product_id })))
  const cols = [
    { key: 'name', label: 'Product', priority: 'primary', mobileSlot: 'title', render: (r) => <div className="flex items-center gap-3"><div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-slate-800">{r.image_url ? <img src={r.image_url} alt="" className="h-full w-full object-cover" /> : null}</div><span className="font-medium text-slate-200">{r.name}<small className="block text-xs text-slate-500">{r.category_name || 'Uncategorized'}</small></span></div> },
    { key: 'price', label: 'Price', priority: 'primary', mobileSlot: 'value', align: 'right', render: (r) => r.promotion_percent != null ? <span><s className="mr-2 text-slate-500">{money(r.unit_price)}</s><span className="text-emerald-400">{money(r.current_price)}</span></span> : <span className="text-emerald-400">{money(r.unit_price)}</span> },
    { key: 'stock', label: 'Stock', priority: 'primary', mobileSlot: 'status', render: (r) => <span className={Number(r.quantity) <= Number(r.low_stock_threshold ?? 10) ? 'text-amber-300' : 'text-slate-300'}>{r.quantity ?? 0} units</span> },
    { key: 'status', label: 'Status', priority: 'secondary', mobileSlot: 'meta', render: (r) => <StatusBadge status={r.is_active ? 'Active' : 'Inactive'} /> },
    { key: 'sku', label: 'SKU', priority: 'supporting', mobileSlot: 'expand', render: (r) => r.sku || '—' },
    { key: 'actions', label: '', priority: 'primary', mobileSlot: 'actions', render: (r) => <div className="flex justify-end gap-1">{canPromote && <Button size="sm" variant="ghost" icon={RiPercentLine} onClick={(e) => { e.stopPropagation(); navigate(`/app/promotions/items/products/${r.product_id}`, { state: { item: r, itemType: 'product' } }) }}>Promote</Button>}<Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); navigate(`/app/products/${r.product_id}`) }}>Edit</Button></div> },
  ]

  if (loading) return <LoadingState label="Loading products…" />
  return <div className="space-y-5">
    <PageHeader title="Products" lede="Manage product categories, images, prices, promotions, and branch stock." actions={<Button icon={RiAddLine} onClick={() => navigate('/app/products/new')}>Add product</Button>} />
    {error && <ErrorState message={error.message || 'Could not load products'} />}
    <TableShell search={search} onSearch={setSearch} action={<div className="ml-auto flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
      {branches.length > 1 && <Select aria-label="Filter by branch" className="min-w-36" style={{ width: 'auto' }} value={branchId} onChange={(e) => setBranchId(e.target.value)}>{canPromote && <option value="">All branches</option>}{branches.map((branch) => <option key={branch.branch_id} value={branch.branch_id}>{branch.name}</option>)}</Select>}
      <Select aria-label="Filter by category" className="min-w-36" style={{ width: 'auto' }} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}><option value="">All categories</option>{categories.map((category) => <option key={category.category_id} value={category.category_id}>{category.name}</option>)}</Select>
      <Select aria-label="Filter by stock status" className="min-w-36" style={{ width: 'auto' }} value={stockStatus} onChange={(e) => setStockStatus(e.target.value)}><option value="">All stock</option><option value="in_stock">In stock</option><option value="low_stock">Low stock (10 or fewer)</option><option value="out_of_stock">Out of stock</option></Select>
    </div>}>{rows.length === 0 ? <EmptyState icon={RiArchiveLine} title="No products match these filters." /> : <Table cols={cols} rows={rows} pagination={pagination} onRowClick={(r) => navigate(`/app/products/${r.product_id}`)} />}</TableShell>
  </div>
}
