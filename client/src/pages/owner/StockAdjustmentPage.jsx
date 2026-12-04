import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { RiArrowLeftLine } from 'react-icons/ri'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import { FormField, Input, Select, Textarea } from '../../components/ui/FormField'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, branchesApi, inventoryApi } from '../../lib/api'
import { unwrapList } from '../../lib/owner'

export default function StockAdjustmentPage() {
  const { productId } = useParams()
  const navigate = useNavigate()
  const [product, setProduct] = useState(null)
  const [branches, setBranches] = useState([])
  const [form, setForm] = useState({ movementType: 'adjustment', quantity: '', branchId: '', notes: '' })
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([inventoryApi.getProduct(productId), branchesApi.list({ limit: 100 })]).then(([item, branchResult]) => {
      const list = unwrapList(branchResult)
      setProduct(item); setBranches(list)
      setForm((current) => ({ ...current, branchId: item.stockByBranch?.[0]?.branch_id || list[0]?.branch_id || '' }))
    }).catch((err) => setError(err instanceof ApiError ? err.message : 'Could not load inventory details')).finally(() => setLoading(false))
  }, [productId])

  async function save(event) {
    event.preventDefault(); setBusy(true); setError('')
    try {
      await inventoryApi.adjust(productId, { ...form, quantity: Number(form.quantity), branchId: form.branchId || undefined })
      navigate('/app/inventory')
    } catch (err) { setError(err instanceof ApiError ? err.message : 'Could not save stock adjustment') }
    finally { setBusy(false) }
  }

  if (loading) return <LoadingState label="Loading inventory item…" />
  if (!product) return <ErrorState message={error || 'Product not found'} />
  const branchStock = product.stockByBranch?.find((stock) => stock.branch_id === form.branchId)
  return <div className="mx-auto max-w-3xl space-y-4">
    <Button variant="ghost" icon={RiArrowLeftLine} onClick={() => navigate('/app/inventory')}>Back to inventory</Button>
    <PageHeader title={`Adjust ${product.name}`} lede="Record stock received, returned, written off, or corrected." />
    {error && <ErrorState message={error} />}
    <form className="dashboard-card space-y-5 p-5" onSubmit={save}>
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4"><p className="text-xs text-slate-500">Current quantity at selected shop</p><p className="mt-1 text-xl font-semibold text-white">{branchStock?.quantity ?? 0} units</p></div>
      <div className="grid gap-4 md:grid-cols-2"><FormField label="Movement type" required><Select value={form.movementType} onChange={(event) => setForm({ ...form, movementType: event.target.value })}><option value="purchase">Purchase / receive</option><option value="adjustment">Adjustment</option><option value="write_off">Write off</option><option value="return">Return</option></Select></FormField><FormField label="Shop" required><Select value={form.branchId} onChange={(event) => setForm({ ...form, branchId: event.target.value })} required>{branches.map((branch) => <option key={branch.branch_id} value={branch.branch_id}>{branch.name}</option>)}</Select></FormField></div>
      <FormField label="Quantity change" required hint="Enter a positive number to add units or a negative number to remove them."><Input type="number" step="1" value={form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.value })} required /></FormField>
      <FormField label="Notes"><Textarea value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} /></FormField>
      <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => navigate('/app/inventory')}>Cancel</Button><Button type="submit" loading={busy}>Save adjustment</Button></div>
    </form>
  </div>
}
