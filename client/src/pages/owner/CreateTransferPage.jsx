import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RiArrowLeftLine, RiDeleteBinLine } from 'react-icons/ri'
import Button from '../../components/ui/Button'
import { FormField, Select, Textarea } from '../../components/ui/FormField'
import CodeScanner, { PRODUCT_SCAN_FORMATS } from '../../components/ops/CodeScanner'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, branchesApi, inventoryApi } from '../../lib/api'
import { unwrapList } from '../../lib/owner'

export default function CreateTransferPage() {
  const navigate = useNavigate()
  const [step, setStep] = useState('destination')
  const [fromBranches, setFromBranches] = useState([])
  const [toBranches, setToBranches] = useState([])
  const [products, setProducts] = useState([])
  const [fromBranchId, setFromBranchId] = useState('')
  const [toBranchId, setToBranchId] = useState('')
  const [notes, setNotes] = useState('')
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [scanHint, setScanHint] = useState('')

  const load = useCallback(async () => {
    try {
      const [prod, assignedRes, tenantRes] = await Promise.all([
        inventoryApi.listProducts({ limit: 100, activeOnly: true }),
        branchesApi.list({ limit: 100 }),
        branchesApi.list({ limit: 100, scope: 'tenant' }),
      ])
      const assigned = unwrapList(assignedRes)
      const tenant = unwrapList(tenantRes)
      setProducts(unwrapList(prod))
      setFromBranches(assigned)
      setToBranches(tenant)
      setFromBranchId((current) => current || assigned[0]?.branch_id || '')
      const dest = tenant.find((b) => b.branch_id !== assigned[0]?.branch_id) || tenant[0]
      setToBranchId((current) => current || dest?.branch_id || '')
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load transfer form')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const fromName = fromBranches.find((b) => b.branch_id === fromBranchId)?.name || '—'
  const toName = toBranches.find((b) => b.branch_id === toBranchId)?.name || '—'
  const totalQty = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0)

  const destinations = useMemo(
    () => toBranches.filter((b) => b.branch_id !== fromBranchId),
    [toBranches, fromBranchId],
  )

  async function resolveProduct(code) {
    const needle = code.trim().toLowerCase()
    const local = products.find((p) =>
      String(p.sku || '').toLowerCase() === needle || String(p.product_id) === code.trim(),
    )
    if (local) return local
    try {
      const res = await inventoryApi.listProducts({ sku: code.trim(), activeOnly: true, limit: 1 })
      return unwrapList(res)[0] || null
    } catch {
      return null
    }
  }

  async function recordCode(code) {
    setScanHint('')
    const product = await resolveProduct(code)
    if (!product) {
      setScanHint(`No product found for ${code}.`)
      return
    }
    setItems((prev) => {
      const existing = prev.find((item) => item.productId === product.product_id)
      if (existing) {
        return prev.map((item) =>
          item.productId === product.product_id
            ? { ...item, quantity: Number(item.quantity) + 1 }
            : item,
        )
      }
      return [...prev, {
        productId: product.product_id,
        sku: product.sku || code,
        name: product.name,
        quantity: 1,
      }]
    })
    setScanHint(`${product.name} recorded.`)
  }

  function removeItem(productId) {
    setItems((prev) => prev.filter((item) => item.productId !== productId))
  }

  function continueToScan(event) {
    event.preventDefault()
    if (!fromBranchId || !toBranchId || fromBranchId === toBranchId) {
      setError('Choose two different branches.')
      return
    }
    setError(null)
    setStep('scan')
  }

  async function submit() {
    setBusy(true)
    setError(null)
    try {
      await inventoryApi.createTransfer({
        fromBranchId,
        toBranchId,
        notes: notes || undefined,
        items: items.map((item) => ({
          productId: item.productId,
          quantity: Number(item.quantity),
        })),
      })
      navigate('/app/transfers')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create transfer')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <LoadingState label="Loading transfer form…" />

  return (
    <div className="mx-auto w-full max-w-full space-y-5">
      <div className="flex items-start gap-3">
        {/* <button
          type="button"
          onClick={() => (step === 'scan' ? setStep('destination') : navigate('/app/transfers'))}
          className="rounded-xl p-2 text-slate-500 hover:bg-slate-800 hover:text-slate-200"
          aria-label="Back"
        >
          <RiArrowLeftLine />
        </button> */}
        <div>
          <h1 className="text-xl font-bold text-white">Create stock transfer</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {step === 'destination' ? 'Choose origin and destination, then scan each product once.' : `${fromName} to ${toName}`}
          </p>
        </div>
      </div>

      {error && <ErrorState message={error} />}

      {step === 'destination' && (
        <form className="dashboard-card space-y-4 p-5" onSubmit={continueToScan}>
          <FormField label="From" hint="Your assigned branches only.">
            <Select value={fromBranchId} onChange={(e) => setFromBranchId(e.target.value)} required>
              {fromBranches.map((b) => <option key={b.branch_id} value={b.branch_id}>{b.name}</option>)}
            </Select>
          </FormField>
          <FormField label="Destination" hint="Any other branch in this business.">
            <Select value={toBranchId} onChange={(e) => setToBranchId(e.target.value)} required>
              {destinations.map((b) => <option key={b.branch_id} value={b.branch_id}>{b.name}</option>)}
            </Select>
          </FormField>
          <FormField label="Notes">
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" />
          </FormField>
          <div className="flex justify-end">
            <Button type="submit" disabled={!fromBranchId || !toBranchId}>Continue</Button>
          </div>
        </form>
      )}

      {step === 'scan' && (
        <div className="space-y-5">
          <CodeScanner
            onCode={recordCode}
            disabled={busy}
            formats={PRODUCT_SCAN_FORMATS}
            scanLabel="Scan a product to add it to this transfer"
          />
          {scanHint && <p className="text-sm text-slate-400">{scanHint}</p>}

          <section className="dashboard-card overflow-hidden">
            <div className="border-b border-slate-800 px-5 py-4">
              <h2 className="font-semibold text-white">Products</h2>
            </div>
            {items.length === 0 && (
              <p className="px-5 py-6 text-sm text-slate-500">No products scanned yet.</p>
            )}
            {items.map((item) => (
              <div key={item.productId} className="flex items-center justify-between gap-3 border-b border-slate-800 px-5 py-3 last:border-0">
                <div>
                  <p className="text-sm text-slate-200">{item.name}</p>
                  <p className="font-mono text-[11px] text-slate-500">{item.sku}</p>
                </div>
                <div className="flex items-center gap-3">
                  <p className="text-sm font-semibold text-white">Qty {item.quantity}</p>
                  <button
                    type="button"
                    aria-label={`Remove ${item.name}`}
                    onClick={() => removeItem(item.productId)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-red-500/10 hover:text-red-400"
                  >
                    <RiDeleteBinLine />
                  </button>
                </div>
              </div>
            ))}
            <div className="flex items-center justify-between border-t border-slate-800 px-5 py-3 text-sm">
              <span className="text-slate-500">Total items</span>
              <span className="font-semibold text-white">{totalQty}</span>
            </div>
          </section>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setStep('destination')}>Back</Button>
            <Button type="button" loading={busy} disabled={!items.length} onClick={submit}>
              Create transfer
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
