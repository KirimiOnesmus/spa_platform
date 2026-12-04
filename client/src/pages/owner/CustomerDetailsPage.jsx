import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { RiArrowLeftLine, RiGiftLine } from 'react-icons/ri'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import StatusBadge from '../../components/ui/StatusBadge'
import { Table, TableShell } from '../../components/ui/DataTable'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { FormField, Input, Select, Textarea } from '../../components/ui/FormField'
import Modal from '../../components/ui/Modal'
import { ApiError, customersApi } from '../../lib/api'
import { formatDate, money } from '../../lib/owner'
import { useServerList } from '../../lib/useServerList'

export default function CustomerDetailsPage() {
  const { customerId } = useParams()
  const navigate = useNavigate()
  const [customer, setCustomer] = useState(null)
  const [error, setError] = useState(null)
  const [reward, setReward] = useState(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)

  const load = useCallback(async () => {
    try {
      const c = await customersApi.get(customerId)
      setCustomer(c)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load customer')
    }
  }, [customerId])

  useEffect(() => { load() }, [load])

  const fetchHistory = useCallback((params) => customersApi.history(customerId, params), [customerId])
  const { rows: history, pagination: historyPagination, error: historyError } = useServerList(fetchHistory)

  async function sendReward(event) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const result = await customersApi.reward(customerId, reward)
      setNotice(`Reward sent. Code ${result.promoCode} (${result.label}).`)
      setReward(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send reward')
    } finally {
      setBusy(false)
    }
  }

  if (!customer && !error) return <LoadingState label="Loading customer…" />
  if (error && !customer) return <ErrorState message={error} />

  return (
    <div className="max-w-3xl space-y-5">
      <Button variant="ghost" icon={RiArrowLeftLine} onClick={() => navigate('/app/customers')}>Back</Button>
      {error && <ErrorState message={error} />}
      <PageHeader
        title={customer.name}
        lede={`${customer.phone} · ${customer.email || 'No email'}`}
        actions={<StatusBadge status={customer.status} />}
      />
      {notice && <p className="text-sm feedback-success rounded-xl px-3 py-2 -mt-2">{notice}</p>}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 grid sm:grid-cols-2 gap-4 text-sm">
        <div><p className="text-xs text-slate-500">First visit</p><p>{formatDate(customer.first_visit_at)}</p></div>
        <div><p className="text-xs text-slate-500">Last visit</p><p>{formatDate(customer.last_visit_at)}</p></div>
        <div><p className="text-xs text-slate-500">Marketing</p><p>{customer.marketing_consent ? 'Consent given' : 'No consent on file'}</p></div>
      </div>
      {(customer.contactMethods || []).length > 0 && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <h2 className="font-semibold text-white mb-3">Contact methods</h2>
          <div className="space-y-2 text-sm">
            {customer.contactMethods.map((method) => (
              <div key={method.contact_method_id} className="flex justify-between gap-3">
                <span className="text-slate-400 capitalize">{method.method_type} · {method.purpose}</span>
                <span className="text-slate-200">{method.value}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      <Button icon={RiGiftLine} onClick={() => setReward({ discountType: 'percentage', discountValue: 10, validDays: 30, message: '', channels: ['sms'] })}>Reward customer</Button>
      <TableShell title="Visit history">
        {historyError && <ErrorState message={historyError.message || 'Could not load visit history'} />}
        <Table
          cols={[
            { key: 'service', label: 'Service', priority: 'primary', mobileSlot: 'title', render: (h) => h.service_name },
            { key: 'price', label: 'Price', priority: 'primary', mobileSlot: 'value', align: 'right', render: (h) => <span className="text-emerald-400">{money(h.price)}</span> },
            { key: 'status', label: 'Status', priority: 'primary', mobileSlot: 'status', render: (h) => <StatusBadge status={h.status} /> },
            { key: 'when', label: 'Date', priority: 'secondary', mobileSlot: 'meta', render: (h) => formatDate(h.scheduled_date) },
            { key: 'branch', label: 'Branch', priority: 'supporting', mobileSlot: 'expand', render: (h) => h.branch_name || '—' },
          ]}
          rows={history.map((h) => ({ ...h, id: h.appointment_id }))}
          pagination={historyPagination}
          emptyLabel="No visits yet."
          onRowClick={(h) => navigate(`/app/appointments/${h.appointment_id}`)}
        />
      </TableShell>
      {reward && (
        <Modal title={`Reward ${customer.name}`} eyebrow="Loyalty" onClose={() => setReward(null)}>
          <form className="space-y-4" onSubmit={sendReward}>
            <FormField label="Discount type">
              <Select value={reward.discountType} onChange={(e) => setReward({ ...reward, discountType: e.target.value })}>
                <option value="percentage">Percentage</option>
                <option value="fixed">Fixed amount (KES)</option>
              </Select>
            </FormField>
            <FormField label="Value" required>
              <Input type="number" min="1" value={reward.discountValue} onChange={(e) => setReward({ ...reward, discountValue: Number(e.target.value) })} required />
            </FormField>
            <FormField label="Valid for (days)">
              <Input type="number" min="1" value={reward.validDays} onChange={(e) => setReward({ ...reward, validDays: Number(e.target.value) })} />
            </FormField>
            <FormField label="Message">
              <Textarea value={reward.message} onChange={(e) => setReward({ ...reward, message: e.target.value })} />
            </FormField>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setReward(null)}>Cancel</Button>
              <Button type="submit" loading={busy}>Send reward</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
