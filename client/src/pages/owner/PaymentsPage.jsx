import { useCallback, useEffect, useMemo, useState } from 'react'
import { RiAddLine, RiBankCardLine } from 'react-icons/ri'
import { TableShell, Table } from '../../components/ui/DataTable'
import StatusBadge from '../../components/ui/StatusBadge'
import Button from '../../components/ui/Button'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { FormField, Input, Select } from '../../components/ui/FormField'
import Modal from '../../components/ui/Modal'
import { ApiError, appointmentsApi, ordersApi, paymentsApi } from '../../lib/api'
import { formatDate, money, todayIso, unwrapList } from '../../lib/owner'
import { useSession } from '../../stores/session'
import { ROLES } from '../../lib/auth'

const EMPTY_CASH = { referenceType: 'appointment', referenceId: '', amount: '', paymentPurpose: 'full' }

export default function PaymentsPage() {
  const { user } = useSession()
  const isManager = user?.role === ROLES.MANAGER
  const [accounts, setAccounts] = useState([])
  const [rows, setRows] = useState([])
  const [appointments, setAppointments] = useState([])
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [exceptions, setExceptions] = useState([])

  const load = useCallback(async () => {
    try {
      const [acc, list, appts, ords, ex] = await Promise.all([
        paymentsApi.listAccounts().catch(() => []),
        paymentsApi.list({ limit: 100 }),
        appointmentsApi.list({ limit: 50, from: todayIso(), to: todayIso() }).catch(() => []),
        ordersApi.list({ limit: 50 }).catch(() => []),
        paymentsApi.listExceptions({ status: 'open' }).catch(() => []),
      ])
      setAccounts(Array.isArray(acc) ? acc : acc?.data ?? [])
      setRows(unwrapList(list).map((r) => ({ ...r, id: r.payment_id })))
      setAppointments(unwrapList(appts))
      setOrders(unwrapList(ords))
      setExceptions(Array.isArray(ex) ? ex : unwrapList(ex))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load payments')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const stats = useMemo(() => {
    const confirmed = rows.filter((r) => r.status === 'confirmed')
    const cash = confirmed.filter((r) => r.payment_method === 'cash')
    const today = todayIso()
    const cashToday = cash.filter((r) => String(r.created_at || r.confirmed_at || '').slice(0, 10) === today)
    const sum = (list) => list.reduce((acc, r) => acc + Number(r.amount || 0), 0)
    return {
      confirmed: sum(confirmed),
      cashToday: sum(cashToday),
      pending: sum(rows.filter((r) => r.status === 'pending')),
    }
  }, [rows])

  async function saveCash(event) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await paymentsApi.create({
        referenceType: form.referenceType,
        referenceId: form.referenceId,
        amount: Number(form.amount),
        paymentMethod: 'cash',
        paymentPurpose: form.paymentPurpose,
      })
      setForm(null)
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not record cash payment')
    } finally {
      setBusy(false)
    }
  }

  const refs = form?.referenceType === 'order' ? orders : appointments
  const cols = [
    { key: 'method', label: 'Method', priority: 'primary', mobileSlot: 'title', render: (r) => r.payment_method },
    { key: 'amount', label: 'Amount', priority: 'primary', mobileSlot: 'value', align: 'right', render: (r) => <span className="text-emerald-400">{money(r.amount)}</span> },
    { key: 'status', label: 'Status', priority: 'primary', mobileSlot: 'status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'date', label: 'Date', priority: 'secondary', mobileSlot: 'meta', render: (r) => formatDate(r.created_at) },
    { key: 'id', label: 'Payment', priority: 'supporting', mobileSlot: 'expand', render: (r) => <span className="font-mono text-xs">{String(r.payment_id).slice(0, 8)}</span> },
    { key: 'ref', label: 'For', priority: 'supporting', mobileSlot: 'expand', render: (r) => `${r.reference_type}` },
    { key: 'branch', label: 'Branch', priority: 'supporting', mobileSlot: 'expand', render: (r) => r.branch_name || '—' },
  ]

  if (loading) return <LoadingState label="Loading payments…" />

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-xl font-bold text-white">Payments</h1>
          <p className="text-sm text-slate-500 mt-0.5">
              {isManager
              ? 'Finance for your assigned branches. Record cash for walk-in customers here.'
              : 'Account credentials are configured by the platform admin. Online M-Pesa deposits confirm appointments only after the Safaricom callback.'}
          </p>
        </div>
        <Button icon={RiAddLine} onClick={() => setForm({
          ...EMPTY_CASH,
          referenceId: appointments[0]?.appointment_id || orders[0]?.order_id || '',
          amount: appointments[0]?.price || '',
        })}>Record cash</Button>
      </div>
      {error && <ErrorState message={error} />}
      {exceptions.length > 0 && (
        <section className="dashboard-card space-y-3 p-5">
          <div>
            <h2 className="text-sm font-semibold text-white">Paid after the slot was taken</h2>
            <p className="text-xs text-slate-500">M-Pesa succeeded but the hold had expired and someone else was booked. Refund or rebook from here — the system will not double-book.</p>
          </div>
          <ul className="space-y-3 text-sm text-slate-300">
            {exceptions.map((row) => (
              <li key={row.exception_id} className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p>{row.staff_name || 'Staff'} · {row.service_name || 'Service'} · {money(row.amount)}</p>
                  <p className="text-xs text-slate-500">{row.payer_phone || 'No payer phone'} · {String(row.reason || '').replace(/_/g, ' ')} · {row.gateway_ref || 'no receipt yet'}</p>
                </div>
                <Button size="sm" variant="secondary" loading={busy} onClick={async () => {
                  setBusy(true)
                  try {
                    await paymentsApi.resolveException(row.exception_id, { status: 'resolved' })
                    await load()
                  } catch (err) {
                    setError(err instanceof ApiError ? err.message : 'Could not close exception')
                  } finally {
                    setBusy(false)
                  }
                }}>Mark resolved</Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="grid md:grid-cols-3 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Confirmed</p>
          <p className="text-lg text-emerald-400 mt-1">{money(stats.confirmed)}</p>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Cash today</p>
          <p className="text-lg text-white mt-1">{money(stats.cashToday)}</p>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Pending</p>
          <p className="text-lg text-amber-300 mt-1">{money(stats.pending)}</p>
        </div>
      </div>
      {!isManager && (
        <div className="grid md:grid-cols-3 gap-4">
          {accounts.map((a) => (
            <div key={a.account_id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
              <p className="text-sm font-semibold text-white">{a.account_name}</p>
              <p className="text-xs text-slate-500 mt-1">{a.provider}</p>
              <div className="mt-3"><StatusBadge status={a.verification_status || 'unverified'} /></div>
            </div>
          ))}
          {accounts.length === 0 && (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 text-sm text-slate-500">No payment accounts yet. Ask the platform admin to configure one.</div>
          )}
        </div>
      )}
      <TableShell search={search} onSearch={setSearch}>
        {rows.length === 0 ? <EmptyState icon={RiBankCardLine} title="No payments yet." /> : <Table cols={cols} rows={rows.filter((r) => String(r.payment_id).includes(search) || String(r.payment_method).includes(search.toLowerCase()) || String(r.branch_name || '').toLowerCase().includes(search.toLowerCase()))} />}
      </TableShell>
      {form && (
        <Modal title="Record cash payment" eyebrow="Walk-in" onClose={() => setForm(null)}>
          <form className="space-y-4" onSubmit={saveCash}>
            <FormField label="Paid for">
              <Select value={form.referenceType} onChange={(e) => setForm({ ...form, referenceType: e.target.value, referenceId: '' })}>
                <option value="appointment">Appointment</option>
                <option value="order">Order</option>
              </Select>
            </FormField>
            <FormField label={form.referenceType === 'order' ? 'Order' : 'Appointment'} required>
              <Select value={form.referenceId} onChange={(e) => {
                const id = e.target.value
                const match = refs.find((r) => (r.appointment_id || r.order_id) === id)
                setForm({ ...form, referenceId: id, amount: match?.price || match?.total_amount || form.amount })
              }} required>
                <option value="">Select</option>
                {form.referenceType === 'appointment' && appointments.map((a) => (
                  <option key={a.appointment_id} value={a.appointment_id}>
                    {a.customer_name} · {a.service_name} · {money(a.price)}
                  </option>
                ))}
                {form.referenceType === 'order' && orders.map((o) => (
                  <option key={o.order_id} value={o.order_id}>
                    {o.customer_name} · {money(o.total_amount)}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Purpose">
              <Select value={form.paymentPurpose} onChange={(e) => setForm({ ...form, paymentPurpose: e.target.value })}>
                <option value="full">Full</option>
                <option value="deposit">Deposit</option>
                <option value="balance">Balance</option>
              </Select>
            </FormField>
            <FormField label="Amount (KES)" required>
              <Input type="number" min="0" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
            </FormField>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setForm(null)}>Cancel</Button>
              <Button type="submit" loading={busy}>Confirm cash</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
