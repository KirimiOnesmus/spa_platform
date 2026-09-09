import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RiAddLine, RiUserLine } from 'react-icons/ri'
import { TableShell, Table } from '../../components/ui/DataTable'
import Button from '../../components/ui/Button'
import StatusBadge from '../../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { FormField, Input } from '../../components/ui/FormField'
import Modal from '../../components/ui/Modal'
import { ApiError, customersApi } from '../../lib/api'
import { formatDate, initials, unwrapList } from '../../lib/owner'

export default function CustomersPage() {
  const navigate = useNavigate()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await customersApi.list({ limit: 100, search: search.trim() || undefined })
      setRows(unwrapList(res).map((r) => ({ ...r, id: r.tenant_customer_id })))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load customers')
    } finally {
      setLoading(false)
    }
  }, [search])

  useEffect(() => { load() }, [load])

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    try {
      await customersApi.create(form)
      setForm(null)
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not add customer')
    } finally {
      setBusy(false)
    }
  }

  const cols = [
    { key: 'name', label: 'Customer', priority: 'primary', mobileSlot: 'title', render: (r) => (
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 rounded-full bg-indigo-600/20 border border-indigo-500/20 flex items-center justify-center text-indigo-300 text-xs font-bold">{initials(r.name)}</div>
          <div>
            <p className="font-medium text-slate-200 text-sm">{r.name}</p>
            <p className="text-xs text-slate-500">{r.email || '—'}</p>
          </div>
        </div>
      ),
    },
    { key: 'status', label: 'Status', priority: 'primary', mobileSlot: 'status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'since', label: 'Customer since', priority: 'secondary', mobileSlot: 'meta', render: (r) => formatDate(r.first_visit_at) },
    { key: 'phone', label: 'Phone', priority: 'secondary', mobileSlot: 'expand' },
  ]

  if (loading) return <LoadingState label="Loading customers…" />

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Customers</h1>
          <p className="text-sm text-slate-500 mt-0.5">{rows.length} registered customers</p>
        </div>
        <Button icon={RiAddLine} onClick={() => setForm({ name: '', phone: '', email: '', marketingConsent: true })}>Add Customer</Button>
      </div>
      {error && <ErrorState message={error} />}
      <TableShell search={search} onSearch={setSearch}>
        {rows.length === 0 ? (
          <EmptyState icon={RiUserLine} title="No customers found." />
        ) : (
          <Table cols={cols} rows={rows} onRowClick={(r) => navigate(`/app/customers/${r.tenant_customer_id}`)} />
        )}
      </TableShell>
      {form && (
        <Modal title="Add customer" eyebrow="People" onClose={() => setForm(null)}>
          <form className="space-y-4" onSubmit={save}>
            <FormField label="Name" required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></FormField>
            <FormField label="Phone" required><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required placeholder="07xx or +2547xx" /></FormField>
            <FormField label="Email"><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></FormField>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setForm(null)}>Cancel</Button>
              <Button type="submit" loading={busy}>Save</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
