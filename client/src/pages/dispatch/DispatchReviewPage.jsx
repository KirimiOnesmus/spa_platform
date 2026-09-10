import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Button from '../../components/ui/Button'
import StatusBadge from '../../components/ui/StatusBadge'
import { FormField, Input, Select, Textarea } from '../../components/ui/FormField'
import CodeScanner, { PRODUCT_SCAN_FORMATS } from '../../components/ops/CodeScanner'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, inventoryApi, ordersApi } from '../../lib/api'
import { unwrapList } from '../../lib/owner'

const COURIERS = ['G4S', 'Wells Fargo', 'Fargo', 'Sendy', 'Pickup Mtaani', 'Other']

export default function DispatchReviewPage() {
  const navigate = useNavigate()
  const [orders, setOrders] = useState([])
  const [transfers, setTransfers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [scan, setScan] = useState(null)
  const [codes, setCodes] = useState([])
  const [handoff, setHandoff] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const [orderRes, transferRes] = await Promise.all([
        ordersApi.list({ limit: 50 }),
        inventoryApi.listTransfers({ limit: 50 }),
      ])
      setOrders(unwrapList(orderRes))
      setTransfers(unwrapList(transferRes))
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load dispatch work')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  function recordPickupCode(code) {
    const value = code.trim()
    if (!value) return
    setCodes((prev) => (prev.includes(value) ? prev : [...prev, value]))
  }

  async function submitScan(event) {
    event.preventDefault()
    setBusy(true)
    try {
      await ordersApi.pickupScan(scan.order_id, { codes })
      setScan(null)
      setCodes([])
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Scan did not match the order items')
    } finally {
      setBusy(false)
    }
  }

  async function submitHandoff(event) {
    event.preventDefault()
    setBusy(true)
    try {
      const courierName = handoff.courierName === 'Other' ? handoff.otherCourier : handoff.courierName
      await ordersApi.handoff(handoff.order_id, { courierName, courierNotes: handoff.notes })
      setHandoff(null)
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not record courier handoff')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <LoadingState label="Loading review & dispatch…" />

  const pickup = orders.filter((o) => o.status === 'out_for_delivery')
  const drafts = transfers.filter((t) => t.status === 'draft')

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Scan & dispatch</h1>
        <p className="mt-1 text-sm text-slate-500">Scan items at the branch, then record the courier after drop-off. Draft stock transfers can be dispatched from here.</p>
      </div>
      {error && <ErrorState message={error} />}
      <section className="dashboard-card overflow-hidden">
        <div className="border-b border-slate-800 px-5 py-4"><h2 className="font-semibold text-white">Assigned orders</h2></div>
        {pickup.length === 0 && <p className="px-5 py-6 text-sm text-slate-500">No orders assigned for pickup.</p>}
        {pickup.map((row) => (
          <div key={row.order_id} className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-3 last:border-0">
            <button type="button" className="text-left" onClick={() => navigate(`/app/orders/${row.order_id}`)}>
              <p className="text-sm text-slate-200">{row.customer_name}</p>
              <p className="text-xs text-slate-500">{row.branch_name}</p>
            </button>
            <div className="flex items-center gap-2">
              <StatusBadge status={row.status} />
              {!row.pickup_verified_at && (
                <Button size="sm" onClick={() => { setScan(row); setCodes([]); setHandoff(null) }}>
                  Scan pickup
                </Button>
              )}
              {row.pickup_verified_at && (
                <Button size="sm" onClick={() => { setHandoff({ ...row, courierName: 'Sendy', otherCourier: '', notes: '' }); setScan(null) }}>
                  Record courier
                </Button>
              )}
            </div>
          </div>
        ))}
      </section>
      <section className="dashboard-card overflow-hidden">
        <div className="border-b border-slate-800 px-5 py-4"><h2 className="font-semibold text-white">Draft transfers</h2></div>
        {drafts.length === 0 && <p className="px-5 py-6 text-sm text-slate-500">No draft transfers waiting to leave.</p>}
        {drafts.map((row) => (
          <div key={row.transfer_id} className="flex items-center justify-between px-5 py-3">
            <span className="text-sm text-slate-200">{row.from_branch_name} → {row.to_branch_name}</span>
            <Button size="sm" onClick={async () => {
              try {
                await inventoryApi.updateTransferStatus(row.transfer_id, { status: 'dispatched' })
                await load()
              } catch (err) {
                setError(err instanceof ApiError ? err.message : 'Could not dispatch transfer')
              }
            }}>Dispatch</Button>
          </div>
        ))}
      </section>

      {scan && (
        <section className="dashboard-card space-y-4 p-5">
          <div>
            <p className="text-xs uppercase tracking-widest text-indigo-400">Verify items</p>
            <h2 className="mt-1 text-lg font-semibold text-white">Scan pickup</h2>
            <p className="mt-1 text-sm text-slate-500">Scan or type each product code before leaving {scan.branch_name}.</p>
          </div>
          <CodeScanner
            onCode={recordPickupCode}
            disabled={busy}
            formats={PRODUCT_SCAN_FORMATS}
            scanLabel="Scan a product code for this order"
          />
          <div className="flex flex-wrap gap-2">
            {codes.map((c) => (
              <span key={c} className="rounded-lg bg-slate-800 px-2 py-1 text-xs text-slate-300">{c}</span>
            ))}
          </div>
          <form className="flex justify-end gap-2" onSubmit={submitScan}>
            <Button type="button" variant="ghost" onClick={() => setScan(null)}>Cancel</Button>
            <Button type="submit" loading={busy} disabled={!codes.length}>Confirm pickup</Button>
          </form>
        </section>
      )}

      {handoff && (
        <section className="dashboard-card p-5">
          <form className="space-y-4" onSubmit={submitHandoff}>
            <div>
              <p className="text-xs uppercase tracking-widest text-indigo-400">In transit</p>
              <h2 className="mt-1 text-lg font-semibold text-white">Courier handoff</h2>
            </div>
            <FormField label="Courier">
              <Select value={handoff.courierName} onChange={(e) => setHandoff({ ...handoff, courierName: e.target.value })}>
                {COURIERS.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </FormField>
            {handoff.courierName === 'Other' && (
              <FormField label="Courier name">
                <Input
                  value={handoff.otherCourier}
                  onChange={(e) => setHandoff({ ...handoff, otherCourier: e.target.value })}
                  required
                />
              </FormField>
            )}
            <FormField label="Notes"><Textarea value={handoff.notes} onChange={(e) => setHandoff({ ...handoff, notes: e.target.value })} /></FormField>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setHandoff(null)}>Cancel</Button>
              <Button type="submit" loading={busy}>Mark in transit</Button>
            </div>
          </form>
        </section>
      )}
    </div>
  )
}
