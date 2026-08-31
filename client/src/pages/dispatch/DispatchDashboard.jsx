import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSession } from '../../stores/session'
import ClockCard from '../../components/ops/ClockCard'
import Button from '../../components/ui/Button'
import StatusBadge from '../../components/ui/StatusBadge'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { inventoryApi, ordersApi } from '../../lib/api'
import { greeting, todayLabel, unwrapList } from '../../lib/owner'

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

  useEffect(() => { load() }, [load])
  if (loading) return <LoadingState label="Loading dispatch overview…" />

  const today = new Date().toISOString().slice(0, 10)
  const todays = transfers.filter((row) => String(row.created_at || '').slice(0, 10) === today)
  const pending = transfers.filter((row) => ['draft', 'dispatched'].includes(row.status))
  const completed = transfers.filter((row) => ['received', 'closed'].includes(row.status))
  const pendingPickup = orders.filter((o) => o.status === 'out_for_delivery' && !o.pickup_verified_at)
  const inTransitOrders = orders.filter((o) => o.status === 'in_transit')

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-6">
      <section className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-400">Dispatch officer</p>
          <h1 className="text-[28px] font-bold text-white">{greeting()}, {user?.name?.split(' ')[0] || 'there'}.</h1>
        </div>
        <p className="text-sm text-slate-500">{todayLabel()}</p>
      </section>
      {error && <ErrorState message={error} />}

      <section className="grid gap-4 sm:grid-cols-3">
        <article className="dashboard-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Today's transfers</p>
          <p className="mt-3 text-3xl font-bold text-white">{todays.length}</p>
        </article>
        <article className="dashboard-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Pending transfers</p>
          <p className="mt-3 text-3xl font-bold text-white">{pending.length}</p>
        </article>
        <article className="dashboard-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Completed transfers</p>
          <p className="mt-3 text-3xl font-bold text-white">{completed.length}</p>
        </article>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <article className="dashboard-card p-5">
          <p className="text-xs text-slate-500">Orders waiting pickup scan</p>
          <p className="mt-2 text-2xl font-bold text-white">{pendingPickup.length}</p>
        </article>
        <article className="dashboard-card p-5">
          <p className="text-xs text-slate-500">Orders in transit</p>
          <p className="mt-2 text-2xl font-bold text-white">{inTransitOrders.length}</p>
        </article>
      </section>

      <ClockCard />

      <article className="dashboard-card p-8 text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-400">Quick action</p>
        <h2 className="mt-3 text-xl font-bold text-white">New stock transfer</h2>
        <p className="mt-1 text-sm text-slate-500">Scan products or enter a code, then send stock to a branch.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Button onClick={() => navigate('/app/transfers/new')}>Create transfer</Button>
          <Button variant="secondary" onClick={() => navigate('/app/dispatch')}>Scan and dispatch</Button>
        </div>
      </article>

      <article className="dashboard-card overflow-hidden">
        <div className="border-b border-slate-800 px-5 py-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">Recent transfers</h2>
        </div>
        {transfers.length === 0 && <p className="px-5 py-6 text-sm text-slate-500">No transfers yet.</p>}
        {transfers.slice(0, 8).map((row) => (
          <button
            key={row.transfer_id}
            type="button"
            className="flex w-full items-center justify-between gap-3 border-b border-slate-800 px-5 py-3 text-left last:border-0 hover:bg-slate-800/30"
            onClick={() => navigate('/app/transfers')}
          >
            <div className="min-w-0">
              <p className="font-mono text-[11px] text-slate-500">{String(row.transfer_id).slice(0, 8).toUpperCase()}</p>
              <p className="truncate text-sm text-slate-200">{row.from_branch_name || 'Warehouse'} to {row.to_branch_name}</p>
              <p className="text-xs text-slate-500">{row.item_count ? `${row.item_count} items` : 'Stock transfer'}</p>
            </div>
            <StatusBadge status={transferTone(row.status)} />
          </button>
        ))}
      </article>
    </div>
  )
}
