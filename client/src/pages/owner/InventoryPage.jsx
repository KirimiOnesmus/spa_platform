import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RiAddLine, RiAlertLine, RiArchiveLine } from 'react-icons/ri'
import { TableShell, Table } from '../../components/ui/DataTable'
import Button from '../../components/ui/Button'
import StatusBadge from '../../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { FormField, Input, Select, Textarea } from '../../components/ui/FormField'
import Modal from '../../components/ui/Modal'
import { ApiError, branchesApi, inventoryApi } from '../../lib/api'
import { unwrapList } from '../../lib/owner'

export default function InventoryPage() {
  const navigate = useNavigate()
  const [rows, setRows] = useState([])
  const [branches, setBranches] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')
  const [adjust, setAdjust] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const [list, branchRes] = await Promise.all([
        inventoryApi.listProducts({ limit: 100, activeOnly: true }),
        branchesApi.list({ limit: 100 }),
      ])
      setRows(unwrapList(list).map((r) => ({ ...r, id: r.product_id })))
      setBranches(unwrapList(branchRes))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load inventory')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function saveAdjust(event) {
    event.preventDefault()
    setBusy(true)
    try {
      await inventoryApi.adjust(adjust.product_id, {
        movementType: adjust.movementType,
        quantity: Number(adjust.quantity),
        branchId: adjust.branchId || undefined,
        notes: adjust.notes || undefined,
      })
      setAdjust(null)
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not adjust stock')
    } finally {
      setBusy(false)
    }
  }

  const filtered = rows.filter((r) => r.name.toLowerCase().includes(search.toLowerCase()))
  const lowCount = rows.filter((r) => Number(r.quantity) <= Number(r.low_stock_threshold)).length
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
    { key: 'actions', label: '', priority: 'primary', mobileSlot: 'actions', render: (r) => <Button size="sm" onClick={(e) => { e.stopPropagation(); setAdjust({ product_id: r.product_id, name: r.name, movementType: 'adjustment', quantity: 1, branchId: branches[0]?.branch_id || '', notes: '' }) }}>Adjust</Button> },
  ]

  if (loading) return <LoadingState label="Loading inventory…" />

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Inventory</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {rows.length} products tracked
            {lowCount > 0 && <span className="text-amber-400 ml-2">· {lowCount} low stock</span>}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => navigate('/app/transfers/new')}>Transfer Stock</Button>
          <Button icon={RiAddLine} onClick={() => rows[0] && setAdjust({ product_id: rows[0].product_id, name: rows[0].name, movementType: 'adjustment', quantity: 1, branchId: branches[0]?.branch_id || '', notes: '' })}>Stock Adjustment</Button>
        </div>
      </div>
      {error && <ErrorState message={error} />}
      <TableShell search={search} onSearch={setSearch}>
        {filtered.length === 0 ? <EmptyState icon={RiArchiveLine} title="No inventory found." /> : <Table cols={cols} rows={filtered} />}
      </TableShell>
      {adjust && (
        <Modal title={`Adjust ${adjust.name}`} eyebrow="Stock" onClose={() => setAdjust(null)}>
          <form className="space-y-4" onSubmit={saveAdjust}>
            <FormField label="Type">
              <Select value={adjust.movementType} onChange={(e) => setAdjust({ ...adjust, movementType: e.target.value })}>
                <option value="purchase">Purchase / receive</option>
                <option value="adjustment">Adjustment</option>
                <option value="write_off">Write off</option>
                <option value="return">Return</option>
              </Select>
            </FormField>
            <FormField label="Quantity" hint="Use a negative number to reduce stock on adjustment.">
              <Input type="number" value={adjust.quantity} onChange={(e) => setAdjust({ ...adjust, quantity: e.target.value })} required />
            </FormField>
            <FormField label="Branch">
              <Select value={adjust.branchId} onChange={(e) => setAdjust({ ...adjust, branchId: e.target.value })}>
                <option value="">Unspecified</option>
                {branches.map((b) => <option key={b.branch_id} value={b.branch_id}>{b.name}</option>)}
              </Select>
            </FormField>
            <FormField label="Notes"><Textarea value={adjust.notes} onChange={(e) => setAdjust({ ...adjust, notes: e.target.value })} /></FormField>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setAdjust(null)}>Cancel</Button>
              <Button type="submit" loading={busy}>Save adjustment</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
