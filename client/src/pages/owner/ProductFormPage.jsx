import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { RiArrowLeftLine, RiCameraLine } from 'react-icons/ri'
import Button from '../../components/ui/Button'
import { FormField, Input, Textarea } from '../../components/ui/FormField'
import { ErrorState, LoadingState } from '../../components/ui/States'
import CodeScanner, { PRODUCT_SCAN_FORMATS } from '../../components/ops/CodeScanner'
import { ApiError, inventoryApi } from '../../lib/api'

const EMPTY = { name: '', sku: '', description: '', unitPrice: 0 }

export default function ProductFormPage() {
  const { productId } = useParams()
  const navigate = useNavigate()
  const isNew = !productId || productId === 'new'
  const [form, setForm] = useState(EMPTY)
  const [scanning, setScanning] = useState(false)
  const [loading, setLoading] = useState(!isNew)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [scanned, setScanned] = useState('')

  const load = useCallback(async () => {
    if (isNew) return
    try {
      const product = await inventoryApi.getProduct(productId)
      setForm({
        name: product.name || '',
        sku: product.sku || '',
        description: product.description || '',
        unitPrice: product.unit_price ?? 0,
      })
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load product')
    } finally {
      setLoading(false)
    }
  }, [isNew, productId])

  useEffect(() => { load() }, [load])

  function applySku(code) {
    const sku = String(code || '').trim()
    if (!sku) return
    setForm((current) => ({ ...current, sku }))
    setScanned(sku)
    setScanning(false)
  }

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const body = {
        name: form.name.trim(),
        sku: form.sku.trim() || undefined,
        description: form.description.trim() || undefined,
        unitPrice: Number(form.unitPrice),
      }
      if (isNew) {
        const created = await inventoryApi.createProduct(body)
        navigate(`/app/products/${created.productId}`, { replace: true })
      } else {
        await inventoryApi.updateProduct(productId, body)
        await load()
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save product')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <LoadingState label="Loading product…" />
  if (error && !isNew && !form.name) return <ErrorState message={error} />

  return (
    <div className="mx-auto max-w-full space-y-2">
      <Button variant="ghost" icon={RiArrowLeftLine} onClick={() => navigate('/app/products')}>Back</Button>
      <div>
        <h1 className="text-xl font-bold text-white">{isNew ? 'Add product' : 'Edit product'}</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Type the SKU or scan the barcode on the product. Stock is managed on Inventory after this is saved.
        </p>
      </div>
      {error && <ErrorState message={error} />}
      <form className="dashboard-card space-y-4 p-5" onSubmit={save}>
        <FormField label="Name" required>
          <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        </FormField>
        <FormField
          label="SKU"
          hint="Use the barcode on the pack, or type it if the camera cannot read it."
        >
          <div className="flex gap-2">
            <Input
              value={form.sku}
              onChange={(e) => setForm({ ...form, sku: e.target.value })}
              placeholder="Type or scan"
              autoComplete="off"
              className="font-mono"
            />
            <Button
              type="button"
              variant={scanning ? 'secondary' : 'primary'}
              icon={RiCameraLine}
              onClick={() => setScanning((open) => !open)}
            >
              {scanning ? 'Close' : 'Scan'}
            </Button>
          </div>
          {scanned && scanned === form.sku ? (
            <p className="text-xs text-emerald-400">Scanned {scanned}</p>
          ) : null}
        </FormField>
        {scanning ? (
          <CodeScanner
            hideManual
            autoStart
            formats={PRODUCT_SCAN_FORMATS}
            scanLabel="Point the camera at the SKU barcode"
            onCode={applySku}
          />
        ) : null}
        <FormField label="Price (KES)">
          <Input
            type="number"
            min="0"
            step="0.01"
            value={form.unitPrice}
            onChange={(e) => setForm({ ...form, unitPrice: e.target.value })}
            required
          />
        </FormField>
        <FormField label="Description">
          <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </FormField>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={() => navigate('/app/products')}>Cancel</Button>
          <Button type="submit" loading={busy}>{isNew ? 'Add product' : 'Save changes'}</Button>
        </div>
      </form>
    </div>
  )
}
