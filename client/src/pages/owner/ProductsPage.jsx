import { useCallback, useEffect, useState } from 'react'
import { RiAddLine, RiArchiveLine } from 'react-icons/ri'
import { TableShell, Table } from '../../components/ui/DataTable'
import Button from '../../components/ui/Button'
import StatusBadge from '../../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { FormField, Input, Textarea } from '../../components/ui/FormField'
import Modal from '../../components/ui/Modal'
import { ApiError, inventoryApi } from '../../lib/api'
import { money, unwrapList } from '../../lib/owner'

const EMPTY = { name: '', sku: '', description: '', unitPrice: 0 }

export default function ProductsPage() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)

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

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    try {
      const body = { name: form.name, sku: form.sku || undefined, description: form.description || undefined, unitPrice: Number(form.unitPrice) }
      if (form.product_id) await inventoryApi.updateProduct(form.product_id, body)
      else await inventoryApi.createProduct(body)
      setForm(null)
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save product')
    } finally {
      setBusy(false)
    }
  }

  const filtered = rows.filter((r) => r.name.toLowerCase().includes(search.toLowerCase()) || String(r.sku || '').toLowerCase().includes(search.toLowerCase()))
  const cols = [
    { key: 'name', label: 'Product', render: (r) => <span className="font-medium text-slate-200">{r.name}</span> },
    { key: 'sku', label: 'SKU', render: (r) => r.sku || '—' },
    { key: 'price', label: 'Price', render: (r) => <span className="text-emerald-400">{money(r.unit_price)}</span> },
    { key: 'stock', label: 'Stock', render: (r) => r.quantity ?? 0 },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.is_active ? 'Active' : 'Inactive'} /> },
    { key: 'actions', label: '', render: (r) => (
      <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); setForm({ ...EMPTY, ...r, unitPrice: r.unit_price }) }}>Edit</Button>
    ) },
  ]

  if (loading) return <LoadingState label="Loading products…" />

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Products</h1>
          <p className="text-sm text-slate-500 mt-0.5">Retail catalogue. Stock is managed on Inventory.</p>
        </div>
        <Button icon={RiAddLine} onClick={() => setForm({ ...EMPTY })}>Add product</Button>
      </div>
      {error && <ErrorState message={error} />}
      <TableShell search={search} onSearch={setSearch}>
        {filtered.length === 0 ? <EmptyState icon={RiArchiveLine} title="No products yet." /> : <Table cols={cols} rows={filtered} />}
      </TableShell>
      {form && (
        <Modal title={form.product_id ? 'Edit product' : 'Add product'} eyebrow="Catalogue" onClose={() => setForm(null)}>
          <form className="space-y-4" onSubmit={save}>
            <FormField label="Name" required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></FormField>
            <FormField label="SKU"><Input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} /></FormField>
            <FormField label="Price (KES)"><Input type="number" min="0" value={form.unitPrice} onChange={(e) => setForm({ ...form, unitPrice: e.target.value })} /></FormField>
            <FormField label="Description"><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></FormField>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setForm(null)}>Cancel</Button>
              <Button type="submit" loading={busy}>Save</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
