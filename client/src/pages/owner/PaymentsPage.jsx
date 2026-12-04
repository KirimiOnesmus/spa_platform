import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RiAddLine, RiBankCardLine, RiPrinterLine } from 'react-icons/ri'
import { TableShell, Table, TablePagination } from '../../components/ui/DataTable'
import StatusBadge from '../../components/ui/StatusBadge'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { FormField, Input, Select } from '../../components/ui/FormField'
import Modal from '../../components/ui/Modal'
import { ApiError, appointmentsApi, ordersApi, paymentsApi } from '../../lib/api'
import { formatDate, money, todayIso, unwrapList } from '../../lib/owner'
import { useSession } from '../../stores/session'
import { ROLES } from '../../lib/auth'
import { useServerList } from '../../lib/useServerList'

const EMPTY_CASH = { referenceType: 'appointment', referenceId: '', amount: '', paymentPurpose: 'full' }

export default function PaymentsPage() {
  const navigate = useNavigate()
  const { user } = useSession()
  const isManager = user?.role === ROLES.MANAGER
  const [accounts, setAccounts] = useState([])
  const [appointments, setAppointments] = useState([])
  const [orders, setOrders] = useState([])
  const [search, setSearch] = useState('')
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)

  const fetchPayments = useCallback((params) => paymentsApi.list({ ...params, search: search.trim() }), [search])
  const { rows, loading, error, setError, reload: load, pagination, meta } = useServerList(fetchPayments, { search: search.trim() })
  const fetchExceptions = useCallback((params) => paymentsApi.listExceptions(params), [])
  const { rows: exceptions, pagination: exceptionPagination, reload: reloadExceptions } = useServerList(fetchExceptions, { status: 'open' })

  const loadOptions = useCallback(async () => {
    try {
      const [acc, appts, ords] = await Promise.all([
        paymentsApi.listAccounts().catch(() => []),
        appointmentsApi.list({ limit: 50, from: todayIso(), to: todayIso() }).catch(() => []),
        ordersApi.list({ limit: 50 }).catch(() => []),
      ])
      setAccounts(Array.isArray(acc) ? acc : acc?.data ?? [])
      setAppointments(unwrapList(appts))
      setOrders(unwrapList(ords))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load payments')
    }
  }, [])

  useEffect(() => { loadOptions() }, [loadOptions])

  const stats = useMemo(() => {
    return {
      confirmed: Number(meta.summary?.confirmed_total || 0),
      cashToday: Number(meta.summary?.cash_today || 0),
      pending: Number(meta.summary?.pending_total || 0),
    }
  }, [meta.summary])

  async function saveCash(event) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const created = await paymentsApi.create({
        referenceType: form.referenceType,
        referenceId: form.referenceId,
        amount: Number(form.amount),
        paymentMethod: 'cash',
        paymentPurpose: form.paymentPurpose,
      })
      setForm(null)
      await load()
      const paymentId = created?.data?.paymentId ?? created?.paymentId
      const status = created?.data?.status ?? created?.status
      if (paymentId && status === 'confirmed') navigate(`/app/payments/${paymentId}/receipt`)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not record cash payment')
    } finally {
      setBusy(false)
    }
  }

  const refs = form?.referenceType === 'order' ? orders : appointments
  function openReceipt(paymentId) { navigate(`/app/payments/${paymentId}/receipt`) }

  const cols = [
    { key: 'method', label: 'Method', priority: 'primary', mobileSlot: 'title', render: (r) => r.payment_method },
    { key: 'amount', label: 'Amount', priority: 'primary', mobileSlot: 'value', align: 'right', render: (r) => <span className="text-emerald-400">{money(r.amount)}</span> },
    { key: 'status', label: 'Status', priority: 'primary', mobileSlot: 'status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'date', label: 'Date', priority: 'secondary', mobileSlot: 'meta', render: (r) => formatDate(r.created_at) },
    { key: 'id', label: 'Payment', priority: 'supporting', mobileSlot: 'expand', render: (r) => <span className="font-mono text-xs">{String(r.payment_id).slice(0, 8)}</span> },
    { key: 'ref', label: 'For', priority: 'supporting', mobileSlot: 'expand', render: (r) => `${r.reference_type}` },
    { key: 'branch', label: 'Branch', priority: 'supporting', mobileSlot: 'expand', render: (r) => r.branch_name || '—' },
    { key: 'receipt', label: 'Receipt', priority: 'primary', mobileSlot: 'expand', render: (r) => r.receipt_number ? <Button size="sm" variant="secondary" icon={RiPrinterLine} loading={busy} onClick={() => openReceipt(r.payment_id)}>View receipt</Button> : <span className="text-xs text-slate-500">Available after confirmation</span> },
  ]

  if (loading) return <LoadingState label="Loading payments…" />

  return (
    <div className="space-y-5">
      <PageHeader
        title="Payments"
        lede={
          isManager
            ? 'Finance for your assigned branches. Record cash for walk-in customers here.'
            : 'Account credentials are configured by the platform admin. Online M-Pesa deposits confirm appointments only after the Safaricom callback.'
        }
        actions={
          <Button icon={RiAddLine} onClick={() => setForm({
            ...EMPTY_CASH,
            referenceId: appointments[0]?.appointment_id || orders[0]?.order_id || '',
            amount: appointments[0]?.price || '',
          })}>Record cash</Button>
        }
      />
      {error && <ErrorState message={error.message || error} />}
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
                    await Promise.all([load(), reloadExceptions()])
                  } catch (err) {
                    setError(err instanceof ApiError ? err.message : 'Could not close exception')
                  } finally {
                    setBusy(false)
                  }
                }}>Mark resolved</Button>
              </li>
            ))}
          </ul>
          {exceptionPagination.pages > 1 && (
            <TablePagination
              page={exceptionPagination.page}
              pages={exceptionPagination.pages}
              onPageChange={exceptionPagination.onPageChange}
              label={`${((exceptionPagination.page - 1) * 9) + 1}–${Math.min(exceptionPagination.page * 9, exceptionPagination.total)} of ${exceptionPagination.total}`}
            />
          )}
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
        {rows.length === 0 ? <EmptyState icon={RiBankCardLine} title="No payments yet." /> : <Table cols={cols} rows={rows} pagination={pagination} />}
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
