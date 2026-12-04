import { useCallback, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RiArrowRightLine, RiBarcodeLine, RiBox3Line, RiTruckLine } from 'react-icons/ri'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import StatusBadge from '../../components/ui/StatusBadge'
import { FormField, Input, Select, Textarea } from '../../components/ui/FormField'
import CodeScanner, { PRODUCT_SCAN_FORMATS } from '../../components/ops/CodeScanner'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, inventoryApi, ordersApi } from '../../lib/api'
import { unwrapList } from '../../lib/owner'
import { useServerList } from '../../lib/useServerList'
import { TablePagination } from '../../components/ui/DataTable'

const COURIERS = ['G4S', 'Wells Fargo', 'Fargo', 'Sendy', 'Pickup Mtaani', 'Other']

export default function DispatchReviewPage() {
  const navigate = useNavigate()
  const [error, setError] = useState(null)
  const [scan, setScan] = useState(null)
  const [codes, setCodes] = useState([])
  const [scanHint, setScanHint] = useState('')
  const [handoff, setHandoff] = useState(null)
  const [busy, setBusy] = useState(false)

  const fetchOrders = useCallback((params) => ordersApi.list({ ...params, status: 'out_for_delivery' }), [])
  const { rows: orders, loading: ordersLoading, error: orderError, pagination: orderPagination, reload: reloadOrders } = useServerList(fetchOrders, { status: 'out_for_delivery' })
  const fetchTransfers = useCallback((params) => inventoryApi.listTransfers({ ...params, status: 'draft' }), [])
  const { rows: transfers, loading: transfersLoading, error: transferError, pagination: transferPagination, reload: reloadTransfers } = useServerList(fetchTransfers, { status: 'draft' })
  const loading = ordersLoading || transfersLoading
  const load = useCallback(() => Promise.all([reloadOrders(), reloadTransfers()]), [reloadOrders, reloadTransfers])

  const scanItems = scan?.items || []
  const scannedCounts = useMemo(() => codes.reduce((counts, code) => {
    const normalized = String(code).trim().toLowerCase()
    counts[normalized] = (counts[normalized] || 0) + 1
    return counts
  }, {}), [codes])
  const expectedQty = scanItems.reduce((sum, item) => sum + Number(item.quantity || 1), 0)
  const pickupReady = scanItems.length > 0 && scanItems.every((item) =>
    (scannedCounts[String(item.sku || item.product_id).trim().toLowerCase()] || 0) === Number(item.quantity || 1),
  ) && codes.length === expectedQty

  async function beginPickup(row) {
    setBusy(true)
    setError(null)
    try {
      const order = await ordersApi.get(row.order_id)
      setScan(order)
      setCodes([])
      setScanHint('')
      setHandoff(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load order items')
    } finally {
      setBusy(false)
    }
  }

  function recordPickupCode(raw) {
    const value = raw.trim()
    if (!value || !scan) return
    const item = scanItems.find((line) => String(line.sku || line.product_id).trim().toLowerCase() === value.toLowerCase())
    if (!item) {
      setScanHint(`${value} is not on this order.`)
      return
    }
    const key = String(item.sku || item.product_id).trim().toLowerCase()
    const count = scannedCounts[key] || 0
    if (count >= Number(item.quantity || 1)) {
      setScanHint(`All ${item.quantity || 1} ${item.product_name || item.name} units are scanned.`)
      return
    }
    setCodes((prev) => [...prev, value])
    setScanHint(`${item.product_name || item.name} scanned.`)
  }

  async function submitScan(event) {
    event.preventDefault()
    if (!pickupReady) return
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

  if (loading) return <LoadingState label="Loading dispatch queue…" />

  const pickup = orders
  const drafts = transfers

  return (
    <div className="space-y-6">
      <PageHeader title="Scan & dispatch" lede="Verify assigned order items before courier handoff, and scan each stock transfer against its manifest before it leaves." />
      {(error || orderError || transferError) && <ErrorState message={error || orderError?.message || transferError?.message || 'Could not load the dispatch queue'} />}

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="dashboard-card flex items-center gap-3 p-4"><span className="rounded-xl bg-indigo-500/10 p-2.5 text-indigo-300"><RiBarcodeLine /></span><div><p className="text-xs text-slate-500">Orders to verify (page)</p><p className="text-xl font-semibold text-white">{pickup.filter((o) => !o.pickup_verified_at).length}</p></div></div>
        <div className="dashboard-card flex items-center gap-3 p-4"><span className="rounded-xl bg-amber-500/10 p-2.5 text-amber-300"><RiBox3Line /></span><div><p className="text-xs text-slate-500">Draft transfers (page)</p><p className="text-xl font-semibold text-white">{drafts.length}</p></div></div>
        <div className="dashboard-card flex items-center gap-3 p-4"><span className="rounded-xl bg-emerald-500/10 p-2.5 text-emerald-300"><RiTruckLine /></span><div><p className="text-xs text-slate-500">Awaiting courier (page)</p><p className="text-xl font-semibold text-white">{pickup.filter((o) => o.pickup_verified_at).length}</p></div></div>
      </div>

      <section className="dashboard-card overflow-hidden">
        <div className="border-b border-slate-800 px-5 py-4"><h2 className="font-semibold text-white">Assigned order pickups</h2><p className="mt-1 text-sm text-slate-500">Scan the complete product quantities on each order before recording its courier.</p></div>
        {pickup.length === 0 && <p className="px-5 py-6 text-sm text-slate-500">No orders assigned for pickup.</p>}
        {pickup.map((row) => (
          <div key={row.order_id} className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-4 last:border-0">
            <button type="button" className="min-w-48 text-left" onClick={() => navigate(`/app/orders/${row.order_id}`)}>
              <p className="font-medium text-slate-200">{row.customer_name || `Order ${String(row.order_id).slice(0, 8)}`}</p>
              <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">{row.branch_name} <RiArrowRightLine /> {row.item_count || 'Order details'}</p>
            </button>
            <div className="flex items-center gap-2"><StatusBadge status={row.status} />
              {!row.pickup_verified_at
                ? <Button size="sm" onClick={() => beginPickup(row)} loading={busy}>Scan order</Button>
                : <Button size="sm" onClick={() => { setHandoff({ ...row, courierName: 'Sendy', otherCourier: '', notes: '' }); setScan(null) }}>Courier handoff</Button>}
            </div>
          </div>
        ))}
        {orderPagination.pages > 1 && <div className="border-t border-slate-800 p-4"><TablePagination page={orderPagination.page} pages={orderPagination.pages} onPageChange={orderPagination.onPageChange} label={`${((orderPagination.page - 1) * 9) + 1}–${Math.min(orderPagination.page * 9, orderPagination.total)} of ${orderPagination.total}`} /></div>}
      </section>

      <section className="dashboard-card overflow-hidden">
        <div className="border-b border-slate-800 px-5 py-4"><h2 className="font-semibold text-white">Stock transfers awaiting dispatch</h2><p className="mt-1 text-sm text-slate-500">Review the products and quantities, then verify every unit at scan-out.</p></div>
        {drafts.length === 0 && <p className="px-5 py-6 text-sm text-slate-500">No draft transfers waiting to leave.</p>}
        {drafts.map((row) => (
          <div key={row.transfer_id} className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-4 last:border-0">
            <div className="min-w-48 flex-1">
              <p className="font-medium text-slate-200">{row.from_branch_name || 'Warehouse'} <span className="text-slate-500">to</span> {row.to_branch_name}</p>
              <p className="mt-1 text-sm text-slate-400">{row.item_summary || 'Manifest unavailable'} <span className="text-slate-500">· {row.item_count || 0} units</span></p>
            </div>
            <Button size="sm" onClick={() => navigate(`/app/transfers/${row.transfer_id}`)}>Review manifest</Button>
          </div>
        ))}
        {transferPagination.pages > 1 && <div className="border-t border-slate-800 p-4"><TablePagination page={transferPagination.page} pages={transferPagination.pages} onPageChange={transferPagination.onPageChange} label={`${((transferPagination.page - 1) * 9) + 1}–${Math.min(transferPagination.page * 9, transferPagination.total)} of ${transferPagination.total}`} /></div>}
      </section>

      {scan && <section className="dashboard-card space-y-4 p-5">
        <div><p className="text-xs font-medium uppercase tracking-wide text-indigo-400">Order scan verification</p><h2 className="mt-1 text-lg font-semibold text-white">{scan.customer_name || `Order ${String(scan.order_id).slice(0, 8)}`}</h2><p className="mt-1 text-sm text-slate-500">Scan every unit in the order before pickup can be confirmed.</p></div>
        <div className="divide-y divide-slate-800 rounded-xl border border-slate-800">
          {scanItems.map((item) => {
            const key = String(item.sku || item.product_id).trim().toLowerCase()
            return <div key={item.item_id} className="flex items-center justify-between gap-3 px-4 py-3"><div><p className="text-sm font-medium text-slate-200">{item.product_name || item.name}</p><p className="font-mono text-xs text-slate-500">{item.sku || item.product_id}</p></div><p className="text-sm text-slate-300">{scannedCounts[key] || 0} / {item.quantity || 1}</p></div>
          })}
        </div>
        <CodeScanner onCode={recordPickupCode} disabled={busy} formats={PRODUCT_SCAN_FORMATS} scanLabel="Scan an order product barcode" />
        {scanHint && <p className="text-sm text-slate-400" aria-live="polite">{scanHint}</p>}
        <form className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4" onSubmit={submitScan}>
          <p className="text-sm text-slate-400">{codes.length} of {expectedQty} units verified</p>
          <div className="flex gap-2"><Button type="button" variant="ghost" onClick={() => { setScan(null); setCodes([]) }}>Cancel</Button><Button type="submit" loading={busy} disabled={!pickupReady}>Confirm pickup</Button></div>
        </form>
      </section>}

      {handoff && <section className="dashboard-card p-5"><form className="space-y-4" onSubmit={submitHandoff}>
        <div><p className="text-xs font-medium uppercase tracking-wide text-emerald-400">Verified pickup</p><h2 className="mt-1 text-lg font-semibold text-white">Courier handoff</h2></div>
        <FormField label="Courier"><Select value={handoff.courierName} onChange={(e) => setHandoff({ ...handoff, courierName: e.target.value })}>{COURIERS.map((courier) => <option key={courier} value={courier}>{courier}</option>)}</Select></FormField>
        {handoff.courierName === 'Other' && <FormField label="Courier name"><Input value={handoff.otherCourier} onChange={(e) => setHandoff({ ...handoff, otherCourier: e.target.value })} required /></FormField>}
        <FormField label="Handoff notes"><Textarea value={handoff.notes} onChange={(e) => setHandoff({ ...handoff, notes: e.target.value })} placeholder="Optional" /></FormField>
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => setHandoff(null)}>Cancel</Button><Button type="submit" loading={busy}>Record courier handoff</Button></div>
      </form></section>}
    </div>
  )
}
