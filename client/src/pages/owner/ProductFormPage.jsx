import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { RiArrowLeftLine, RiCameraLine, RiCloseLine, RiImageAddLine, RiAddLine } from 'react-icons/ri'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import { FormField, Input, Select, Textarea } from '../../components/ui/FormField'
import { ErrorState, LoadingState } from '../../components/ui/States'
import CodeScanner, { PRODUCT_SCAN_FORMATS } from '../../components/ops/CodeScanner'
import { ApiError, branchesApi, inventoryApi } from '../../lib/api'
import { readCoverImage, unwrapList } from '../../lib/owner'
import Modal from '../../components/ui/Modal'

const EMPTY = { name: '', sku: '', description: '', unitPrice: 0, categoryId: '', imageUrls: [], initialQuantity: 0, branchId: '' }

export default function ProductFormPage() {
  const { productId } = useParams()
  const navigate = useNavigate()
  const isNew = !productId || productId === 'new'
  const [form, setForm] = useState(EMPTY)
  const [categories, setCategories] = useState([])
  const [branches, setBranches] = useState([])
  const [newCategory, setNewCategory] = useState(false)
  const [categoryName, setCategoryName] = useState('')
  const [scanning, setScanning] = useState(false)
  const [loading, setLoading] = useState(!isNew)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [scanned, setScanned] = useState('')

  const load = useCallback(async () => {
    try {
      const [categoryResult, branchResult] = await Promise.all([inventoryApi.listCategories(), branchesApi.list({ limit: 100 })])
      setCategories(unwrapList(categoryResult))
      setBranches(unwrapList(branchResult))
      if (!isNew) {
        const product = await inventoryApi.getProduct(productId)
        setForm({
          name: product.name || '', sku: product.sku || '', description: product.description || '',
          unitPrice: product.unit_price ?? 0, categoryId: product.category_id || '',
          imageUrls: product.images?.length ? product.images : product.image_url ? [product.image_url] : [],
          initialQuantity: 0, branchId: '',
        })
      }
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load product details')
    } finally { setLoading(false) }
  }, [isNew, productId])

  useEffect(() => { load() }, [load])

  function applySku(code) {
    const sku = String(code || '').trim()
    if (!sku) return
    setForm((current) => ({ ...current, sku }))
    setScanned(sku)
    setScanning(false)
  }

  async function addImages(event) {
    const files = [...(event.target.files || [])]
    event.target.value = ''
    try {
      const remaining = Math.max(0, 5 - form.imageUrls.length)
      const values = await Promise.all(files.slice(0, remaining).map((file) => readCoverImage(file)))
      setForm((current) => ({ ...current, imageUrls: [...current.imageUrls, ...values].slice(0, 5) }))
    } catch { setError('Could not read one of those images') }
  }

  async function saveCategory(event) {
    event.preventDefault()
    try {
      const created = await inventoryApi.createCategory({ name: categoryName.trim() })
      const id = created?.categoryId || created?.data?.categoryId
      const next = await inventoryApi.listCategories()
      setCategories(unwrapList(next))
      if (id) setForm((current) => ({ ...current, categoryId: id }))
      setCategoryName(''); setNewCategory(false)
    } catch (err) { setError(err instanceof ApiError ? err.message : 'Could not add category') }
  }

  async function save(event) {
    event.preventDefault(); setBusy(true); setError(null)
    try {
      const body = {
        name: form.name.trim(), sku: form.sku.trim() || undefined,
        description: form.description.trim() || undefined, unitPrice: Number(form.unitPrice),
        categoryId: form.categoryId || undefined, imageUrls: form.imageUrls,
      }
      if (isNew) {
        body.initialQuantity = Number(form.initialQuantity || 0)
        if (body.initialQuantity > 0) body.branchId = form.branchId || undefined
        const created = await inventoryApi.createProduct(body)
        navigate(`/app/products/${created.productId}`, { replace: true })
      } else {
        await inventoryApi.updateProduct(productId, body)
        await load()
      }
    } catch (err) { setError(err instanceof ApiError ? err.message : 'Could not save product') }
    finally { setBusy(false) }
  }

  if (loading) return <LoadingState label="Loading product…" />
  if (error && !isNew && !form.name) return <ErrorState message={error} />

  const editor = (
    <>
      {error && <ErrorState message={error} />}
      <form className="dashboard-card space-y-5 p-5" onSubmit={save}>
        <div className="grid gap-4 md:grid-cols-2">
          <FormField label="Product name" required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></FormField>
          <FormField label="Category" hint="Categories can be used to filter products.">
            <div className="flex gap-2"><Select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}><option value="">Uncategorized</option>{categories.map((c) => <option key={c.category_id} value={c.category_id}>{c.name}</option>)}</Select><Button type="button" variant="secondary" icon={RiAddLine} onClick={() => setNewCategory(true)}>Add</Button></div>
          </FormField>
        </div>
        <FormField label="SKU / barcode" hint="Type the SKU or scan the product barcode.">
          <div className="flex gap-2"><Input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} placeholder="Type or scan" autoComplete="off" className="font-mono" /><Button type="button" variant={scanning ? 'secondary' : 'primary'} icon={RiCameraLine} onClick={() => setScanning((open) => !open)}>{scanning ? 'Close' : 'Scan'}</Button></div>
          {scanned && scanned === form.sku ? <p className="text-xs text-emerald-400">Scanned {scanned}</p> : null}
        </FormField>
        {scanning && <CodeScanner hideManual autoStart formats={PRODUCT_SCAN_FORMATS} scanLabel="Point the camera at the SKU barcode" onCode={applySku} />}
        <div className="grid gap-4 md:grid-cols-2">
          <FormField label="Price (KES)" required><Input type="number" min="0" step="0.01" value={form.unitPrice} onChange={(e) => setForm({ ...form, unitPrice: e.target.value })} required /></FormField>
          {isNew && <FormField label="Opening stock" hint="Enter the units currently on hand. Low stock alerts start at 10 units."><Input type="number" min="0" step="1" value={form.initialQuantity} onChange={(e) => setForm({ ...form, initialQuantity: e.target.value })} /></FormField>}
        </div>
        {isNew && <FormField label="Stock location" required={Number(form.initialQuantity) > 0} hint="Choose which shop should receive the opening stock."><Select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })} required={Number(form.initialQuantity) > 0}><option value="">Select shop</option>{branches.map((b) => <option key={b.branch_id} value={b.branch_id}>{b.name}</option>)}</Select></FormField>}
        <FormField label="Product images" hint="Add up to five images. The first image is used as the catalogue cover.">
          <div className="flex flex-nowrap gap-3 overflow-x-auto pb-2">{form.imageUrls.map((url, index) => <div key={`${index}-${url.slice(0, 30)}`} className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-slate-700"><img src={url} alt={`Product ${index + 1}`} className="h-full w-full object-cover" /><button type="button" aria-label="Remove image" onClick={() => setForm((current) => ({ ...current, imageUrls: current.imageUrls.filter((_, i) => i !== index) }))} className="absolute right-1 top-1 rounded-full bg-slate-950/90 p-1 text-white"><RiCloseLine /></button></div>)}
            {form.imageUrls.length < 5 && <label className="flex h-24 w-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-slate-700 text-xs text-slate-400 hover:border-indigo-400"><RiImageAddLine className="text-xl" />Add image<input type="file" accept="image/*" multiple className="sr-only" onChange={addImages} /></label>}</div>
        </FormField>
        <FormField label="Description"><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></FormField>
        <div className="flex justify-end gap-2 pt-2"><Button type="button" variant="ghost" onClick={() => navigate('/app/products')}>Cancel</Button><Button type="submit" loading={busy}>{isNew ? 'Add product' : 'Save changes'}</Button></div>
      </form>
    </>
  )
  return <>
    {isNew
      ? <Modal title="Add product" eyebrow="Catalogue · Stock" onClose={() => navigate('/app/products')}>{editor}</Modal>
      : <div className="mx-auto max-w-4xl space-y-3"><Button variant="ghost" icon={RiArrowLeftLine} onClick={() => navigate('/app/products')}>Back</Button><PageHeader title="Edit product" lede="Update the catalogue listing and product images." />{editor}</div>}
    {newCategory && <Modal title="Add product category" eyebrow="Catalogue" onClose={() => setNewCategory(false)}><form className="space-y-4" onSubmit={saveCategory}><FormField label="Category name" required><Input value={categoryName} onChange={(e) => setCategoryName(e.target.value)} required autoFocus /></FormField><div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => setNewCategory(false)}>Cancel</Button><Button type="submit">Save category</Button></div></form></Modal>}
  </>
}
