import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { RiArrowLeftLine, RiFileTextLine } from 'react-icons/ri'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import StatusBadge from '../../components/ui/StatusBadge'
import { Table, TableShell } from '../../components/ui/DataTable'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, ordersApi, usersApi } from '../../lib/api'
import { formatDate, money, unwrapList, useAutoRefresh } from '../../lib/owner'
import { useSession } from '../../stores/session'
import { ROLES } from '../../lib/auth'
import Modal from '../../components/ui/Modal'
import { FormField, Select } from '../../components/ui/FormField'
import { useServerList } from '../../lib/useServerList'

const NEXT = {
  pending_payment: 'confirmed',
  confirmed: 'preparing',
  preparing: 'ready_for_pickup',
  ready_for_pickup: 'out_for_delivery',
  out_for_delivery: 'completed',
}

export default function OrderDetailsPage() {
  const { orderId } = useParams()
  const navigate = useNavigate()
  const { user } = useSession()
  const [order, setOrder] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [officers, setOfficers] = useState([])
  const [releaseTo, setReleaseTo] = useState('')
  const [showRelease, setShowRelease] = useState(false)
  const fetchItems = useCallback((params) => ordersApi.items(orderId, params), [orderId])
  const { rows: orderItems, pagination: itemPagination } = useServerList(fetchItems)

  const load = useCallback(async () => {
    try {
      setOrder(await ordersApi.get(orderId, { includeItems: false }))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load order')
    }
  }, [orderId])

  useEffect(() => { load() }, [load])
  useAutoRefresh(load, 8000)

  const canCancel = order && !['out_for_delivery', 'in_transit', 'completed', 'cancelled', 'refunded', 'returned'].includes(order.status)
  const canRelease = order && [ROLES.OWNER, ROLES.MANAGER].includes(user?.role) && ['confirmed', 'preparing', 'ready_for_pickup'].includes(order.status)

  async function release() {
    setBusy(true)
    try {
      await ordersApi.release(orderId, { dispatchUserId: releaseTo })
      setShowRelease(false)
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not release this order')
    } finally {
      setBusy(false)
    }
  }

  async function setStatus(status) {
    setBusy(true)
    try {
      await ordersApi.updateStatus(orderId, { status })
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update order')
    } finally {
      setBusy(false)
    }
  }

  if (!order && !error) return <LoadingState label="Loading order…" />
  if (error && !order) return <ErrorState message={error} />

  return (
    <div className="max-w-3xl space-y-5">
      <Button variant="ghost" icon={RiArrowLeftLine} onClick={() => navigate('/app/orders')}>Back</Button>
      {error && <ErrorState message={error} />}
      <PageHeader
        title={order.customer_name}
        lede={<span className="font-mono">{order.order_id}</span>}
        actions={<StatusBadge status={order.status} />}
      />
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 grid sm:grid-cols-2 gap-4 text-sm">
        <div><p className="text-xs text-slate-500">Branch</p><p>{order.branch_name}</p></div>
        <div><p className="text-xs text-slate-500">Type</p><p>{order.order_type}</p></div>
        <div><p className="text-xs text-slate-500">Total</p><p className="text-emerald-400">{money(order.total_amount)}</p></div>
        <div><p className="text-xs text-slate-500">Paid</p><p>{money(order.amount_paid)}</p></div>
        {order.courier_name && <div><p className="text-xs text-slate-500">Courier</p><p>{order.courier_name}</p></div>}
        {order.assigned_dispatch_id && <div><p className="text-xs text-slate-500">Dispatch</p><p>Assigned</p></div>}
      </div>
      <TableShell title="Items">
        <Table
          cols={[
            { key: 'product', label: 'Product', priority: 'primary', mobileSlot: 'title', render: (item) => item.product_name },
            { key: 'total', label: 'Total', priority: 'primary', mobileSlot: 'value', align: 'right', render: (item) => <span className="text-emerald-400">{money(item.total_price)}</span> },
            { key: 'qty', label: 'Qty', priority: 'secondary', mobileSlot: 'meta', align: 'right', render: (item) => `× ${item.quantity}` },
            { key: 'unit', label: 'Unit price', priority: 'supporting', mobileSlot: 'expand', align: 'right', render: (item) => money(item.unit_price ?? item.price) },
          ]}
          rows={orderItems}
          pagination={itemPagination}
          emptyLabel="No items on this order."
        />
      </TableShell>
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800"><h2 className="font-semibold text-white">Movement</h2></div>
        {(order.history || []).length === 0 && <p className="px-5 py-4 text-sm text-slate-500">No status history yet.</p>}
        {(order.history || []).map((h) => (
          <div key={h.history_id} className="px-5 py-3 text-sm border-b border-slate-800 last:border-0">
            <p className="text-slate-200">{h.previous_status || 'new'} → {h.new_status}</p>
            <p className="text-xs text-slate-500">{formatDate(h.created_at)} {h.changed_by_name ? `· ${h.changed_by_name}` : ''}</p>
          </div>
        ))}
      </div>
      {(order.ratings || []).length > 0 && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-2">
          <h2 className="font-semibold text-white">Reviews</h2>
          {order.ratings.map((r) => (
            <p key={r.rating_id} className="text-sm text-slate-300">{r.score}/5 · {r.comment || 'No comment'}</p>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {[ROLES.OWNER, ROLES.MANAGER].includes(user?.role) && <Button variant="secondary" icon={RiFileTextLine} onClick={() => navigate(`/app/orders/${orderId}/invoice`)}>View invoice</Button>}
        {canRelease && <Button loading={busy} onClick={async () => {
          try {
            const list = await usersApi.list({ role: 'dispatch_officer', limit: 50 })
            const rows = unwrapList(list)
            setOfficers(rows)
            setReleaseTo(rows[0]?.user_id || '')
            setShowRelease(true)
          } catch (err) {
            setError(err instanceof ApiError ? err.message : 'Could not load dispatch officers')
          }
        }}>Release at 3:30pm</Button>}
        {NEXT[order.status] && !canRelease && <Button loading={busy} onClick={() => setStatus(NEXT[order.status])}>Mark {NEXT[order.status].replace(/_/g, ' ')}</Button>}
        {canCancel && <Button variant="danger" loading={busy} onClick={() => setStatus('cancelled')}>Cancel order</Button>}
      </div>
      {showRelease && (
        <Modal title="Release to dispatch" eyebrow="From 3:30pm EAT" onClose={() => setShowRelease(false)}>
          <div className="space-y-4">
            <FormField label="Dispatch officer">
              <Select value={releaseTo} onChange={(e) => setReleaseTo(e.target.value)}>
                {officers.map((o) => <option key={o.user_id} value={o.user_id}>{o.name}</option>)}
              </Select>
            </FormField>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setShowRelease(false)}>Cancel</Button>
              <Button loading={busy} disabled={!releaseTo} onClick={release}>Assign & release</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
