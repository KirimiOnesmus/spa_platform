import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RiBarcodeLine, RiBox3Line, RiCheckboxCircleLine, RiTimeLine, RiTruckLine } from 'react-icons/ri'
import { useSession } from '../../stores/session'
import ClockCard from '../../components/ops/ClockCard'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import StatusBadge from '../../components/ui/StatusBadge'
import InteractiveTrendChart from '../../components/ui/InteractiveTrendChart'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { inventoryApi, ordersApi } from '../../lib/api'
import { addDaysIso, greeting, todayIso, todayLabel, unwrapList } from '../../lib/owner'
import { buildDailyCountSeries } from '../../lib/chartData'
import './DispatchDashboard.css'

function transferTone(status) {
  if (status === 'received' || status === 'closed') return 'completed'
  if (status === 'dispatched') return 'in_transit'
  if (status === 'discrepancy_flagged') return 'discrepancy_flagged'
  return status
}

export default function DispatchDashboard() {
  const { user } = useSession()
  const navigate = useNavigate()
  const [transfers, setTransfers] = useState([])
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    try {
      const [t, o] = await Promise.all([
        inventoryApi.listTransfers({ limit: 30 }),
        ordersApi.list({ limit: 20 }),
      ])
      setTransfers(unwrapList(t))
      setOrders(unwrapList(o))
      setError(null)
    } catch (err) {
      setError(err.message || 'Could not load dispatch dashboard')
    } finally {
      setLoading(false)
    }
  }, [])

  // Load operational data from the API when this dashboard opens.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load() }, [load])
  if (loading) return <LoadingState label="Loading dispatch overview…" />

  const today = todayIso()
  const todays = transfers.filter((row) => String(row.created_at || '').slice(0, 10) === today)
  const completed = transfers.filter((row) => ['received', 'closed'].includes(row.status))
  const pendingPickup = orders.filter((o) => o.status === 'out_for_delivery' && !o.pickup_verified_at)
  const inTransitOrders = orders.filter((o) => o.status === 'in_transit')
  const transferChart = buildDailyCountSeries({ rows: transfers, startDate: addDaysIso(today, -6), days: 7, dateAccessor: (row) => row.created_at })

  return (
    <div className="dispatch-dashboard mx-auto w-full max-w-[1200px]">
      <PageHeader
        size="dash"
        eyebrow="Dispatch officer"
        title={`${greeting()}, ${user?.name?.split(' ')[0] || 'there'}.`}
        actions={<p className="text-sm text-slate-500">{todayLabel()}</p>}
      />
      {error && <ErrorState message={error} />}

      <section className="dispatch-metrics" aria-label="Dispatch summary">
        <Metric icon={RiBarcodeLine} label="Created today" value={todays.length} hint="Stock transfers" />
        <Metric icon={RiBox3Line} label="Awaiting dispatch" value={transfers.filter((row) => row.status === 'draft').length} hint="Manifest scan required" />
        <Metric icon={RiTruckLine} label="Stock in transit" value={transfers.filter((row) => row.status === 'dispatched').length} hint="Awaiting branch receipt" />
        <Metric icon={RiCheckboxCircleLine} label="Completed transfers" value={completed.length} hint="Received in full" />
        <Metric icon={RiBarcodeLine} label="Orders to verify" value={pendingPickup.length} hint="Scan before pickup" />
        <Metric icon={RiTimeLine} label="Orders in transit" value={inTransitOrders.length} hint="Courier handoff complete" />
      </section>

      <InteractiveTrendChart
        title="Transfer activity"
        description="Stock transfers created each day · last seven days"
        data={transferChart}
        valueFormatter={(value) => `${value} ${value === 1 ? 'transfer' : 'transfers'}`}
      />

      <ClockCard />

      <article className="dispatch-action-card">
        <div className="dispatch-action-copy">
          <span className="dispatch-action-icon"><RiBarcodeLine aria-hidden="true" /></span>
          <div><p>NEXT STEP</p><h2>Keep every handoff accounted for.</h2><span>Create a product manifest, verify it at dispatch, then track receipt at the destination.</span></div>
        </div>
        <div className="dispatch-action-buttons">
          <Button onClick={() => navigate('/app/transfers/new')}>Create transfer</Button>
          <Button variant="secondary" onClick={() => navigate('/app/dispatch')}>Scan & dispatch</Button>
        </div>
      </article>

      <article className="dashboard-card overflow-hidden">
        <div className="border-b border-slate-800 px-5 py-4">
          <div><h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">Recent transfers</h2><p className="mt-1 text-xs text-slate-500">Product manifest and current branch handoff status</p></div>
        </div>
        {transfers.length === 0 && <p className="px-5 py-6 text-sm text-slate-500">No transfers yet.</p>}
        {transfers.slice(0, 8).map((row) => (
          <button
            key={row.transfer_id}
            type="button"
            className="flex w-full items-center justify-between gap-3 border-b border-slate-800 px-5 py-4 text-left last:border-0 hover:bg-slate-800/30"
            onClick={() => navigate(`/app/transfers/${row.transfer_id}`)}
          >
            <div className="min-w-0">
              <p className="font-mono text-[11px] text-slate-500">{String(row.transfer_id).slice(0, 8).toUpperCase()}</p>
              <p className="truncate text-sm text-slate-200">{row.from_branch_name || 'Warehouse'} to {row.to_branch_name}</p>
              <p className="truncate text-xs text-slate-500">{row.item_summary || (row.item_count ? `${row.item_count} units` : 'Stock transfer')}</p>
            </div>
            <StatusBadge status={transferTone(row.status)} />
          </button>
        ))}
      </article>
    </div>
  )
}

function Metric({ icon: Icon, label, value, hint }) {
  return (
    <article className="dashboard-card dispatch-metric">
      <div className="dispatch-metric-top"><span>{label}</span><Icon aria-hidden="true" /></div>
      <strong className="tabular-nums">{value}</strong>
      <p>{hint}</p>
    </article>
  )
}
