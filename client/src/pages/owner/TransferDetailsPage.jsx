import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { RiArrowLeftLine, RiArrowRightLine, RiCheckboxCircleLine, RiInboxArchiveLine, RiTruckLine } from 'react-icons/ri'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import StatusBadge from '../../components/ui/StatusBadge'
import CodeScanner, { PRODUCT_SCAN_FORMATS } from '../../components/ops/CodeScanner'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, inventoryApi } from '../../lib/api'
import { useSession } from '../../stores/session'
import { ROLES } from '../../lib/auth'

export default function TransferDetailsPage() {
  const { transferId } = useParams()
  const navigate = useNavigate()
  const { user } = useSession()
  const [transfer, setTransfer] = useState(null)
  const [codes, setCodes] = useState([])
  const [error, setError] = useState(null)
  const [scanHint, setScanHint] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      setTransfer(await inventoryApi.getTransfer(transferId))
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load transfer')
    }
  }, [transferId])

  // Data loading is an external effect; its async completion updates the view.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load() }, [load])

  const isDispatch = user?.role === ROLES.DISPATCH
  const scanMode = isDispatch && transfer?.status === 'draft'
    ? 'dispatch'
    : !isDispatch && ['OWNER', 'MANAGER'].includes(user?.role) && transfer?.status === 'dispatched'
      ? 'receive'
      : null
  const contents = useMemo(() => (transfer?.items || []).map((item) => ({
    ...item,
    code: String(item.sku || item.product_id).trim().toLowerCase(),
  })), [transfer])
  const scannedCounts = useMemo(() => codes.reduce((counts, code) => {
    const key = code.trim().toLowerCase()
    counts[key] = (counts[key] || 0) + 1
    return counts
  }, {}), [codes])
  const scannedQty = codes.length
  const expectedQty = contents.reduce((sum, item) => sum + Number(item.quantity_sent), 0)
  const exactDispatch = contents.every((item) => (scannedCounts[item.code] || 0) === Number(item.quantity_sent))

  function recordCode(raw) {
    const code = raw.trim()
    const item = contents.find((line) => line.code === code.toLowerCase())
    if (!item) {
      setScanHint(`${code} is not on this transfer.`)
      return
    }
    const current = scannedCounts[item.code] || 0
    if (scanMode === 'dispatch' && current >= Number(item.quantity_sent)) {
      setScanHint(`All ${item.quantity_sent} ${item.product_name} units are already scanned.`)
      return
    }
    if (scanMode === 'receive' && current >= Number(item.quantity_sent)) {
      setScanHint(`Received quantity cannot exceed ${item.quantity_sent} for ${item.product_name}.`)
      return
    }
    setCodes((prev) => [...prev, code])
    setScanHint(`${item.product_name} scanned.`)
  }

  async function confirmScan() {
    setBusy(true)
    setError(null)
    try {
      const result = await inventoryApi.updateTransferStatus(transferId, {
        status: scanMode === 'dispatch' ? 'dispatched' : 'received',
        scannedCodes: codes,
      })
      setCodes([])
      setScanHint('')
      await load()
      if (result?.status === 'discrepancy_flagged') {
        setError('Receipt recorded with a shortfall. The transfer is flagged for reconciliation.')
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not confirm the scan')
    } finally {
      setBusy(false)
    }
  }

  if (!transfer) return error ? <ErrorState message={error} /> : <LoadingState label="Loading transfer details…" />

  return (
    <div className="space-y-5">
      <Button variant="ghost" icon={RiArrowLeftLine} onClick={() => navigate('/app/transfers')}>Back to transfers</Button>
      <PageHeader
        title={`Transfer ${String(transfer.transfer_id).slice(0, 8)}`}
        lede="Review the exact stock manifest, dispatch scan, and independent branch receipt."
        actions={<StatusBadge status={transfer.status} />}
      />
      {error && <ErrorState message={error} />}

      <section className="dashboard-card p-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-36 flex-1">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Origin</p>
            <p className="mt-1 font-semibold text-slate-100">{transfer.from_branch_name || 'Warehouse'}</p>
          </div>
          <RiArrowRightLine className="text-xl text-slate-500" aria-hidden="true" />
          <div className="min-w-36 flex-1">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Destination</p>
            <p className="mt-1 font-semibold text-slate-100">{transfer.to_branch_name}</p>
          </div>
          <div className="min-w-24 border-l border-slate-800 pl-4">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Manifest</p>
            <p className="mt-1 font-semibold text-slate-100">{contents.length} products · {expectedQty} units</p>
          </div>
        </div>
        {transfer.notes && <p className="mt-4 border-t border-slate-800 pt-4 text-sm text-slate-400">{transfer.notes}</p>}
      </section>

      <section className="dashboard-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <h2 className="font-semibold text-white">Transfer manifest</h2>
          {transfer.status === 'received' && <span className="inline-flex items-center gap-1.5 text-sm text-emerald-400"><RiCheckboxCircleLine /> Received in full</span>}
        </div>
        <div className="divide-y divide-slate-800">
          {contents.map((item) => {
            const scanned = scannedCounts[item.code] || 0
            return <div key={item.item_id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <div>
                <p className="font-medium text-slate-200">{item.product_name}</p>
                <p className="font-mono text-xs text-slate-500">{item.sku || item.product_id}</p>
              </div>
              <div className="text-right">
                <p className="text-sm font-semibold text-slate-200">{item.quantity_sent} sent</p>
                {item.quantity_received != null && transfer.status !== 'draft' && <p className="text-xs text-slate-500">{item.quantity_received} received</p>}
                {scanMode && <p className="text-xs text-indigo-300">{scanned} / {scanMode === 'dispatch' ? item.quantity_sent : item.quantity_sent} scanned</p>}
              </div>
            </div>
          })}
        </div>
      </section>

      {scanMode && <section className="dashboard-card space-y-4 p-5">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-indigo-500/10 p-2 text-indigo-300">{scanMode === 'dispatch' ? <RiTruckLine /> : <RiInboxArchiveLine />}</div>
          <div>
            <h2 className="font-semibold text-white">{scanMode === 'dispatch' ? 'Scan outgoing stock' : 'Scan received stock'}</h2>
            <p className="mt-1 text-sm text-slate-500">{scanMode === 'dispatch'
              ? 'Scan every unit in the manifest. Stock is deducted only after the full manifest is verified.'
              : 'Scan the items that arrived. A shortfall is recorded and flagged for reconciliation.'}</p>
          </div>
        </div>
        <CodeScanner onCode={recordCode} disabled={busy} formats={PRODUCT_SCAN_FORMATS} scanLabel="Scan a SKU or product barcode" />
        {scanHint && <p className="text-sm text-slate-400" aria-live="polite">{scanHint}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
          <p className="text-sm text-slate-400">{scannedQty} of {expectedQty} units scanned</p>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => { setCodes([]); setScanHint('') }} disabled={!codes.length || busy}>Clear scans</Button>
            <Button onClick={confirmScan} loading={busy} disabled={scanMode === 'dispatch' ? !exactDispatch : !codes.length}>
              {scanMode === 'dispatch' ? 'Confirm dispatch' : 'Confirm receipt'}
            </Button>
          </div>
        </div>
        {scanMode === 'receive' && scannedQty < expectedQty && <p className="text-xs text-amber-400">Confirming fewer units than sent will flag this transfer as a discrepancy.</p>}
      </section>}
    </div>
  )
}
