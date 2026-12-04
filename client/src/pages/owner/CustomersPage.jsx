import { useCallback, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RiAddLine, RiUserLine } from 'react-icons/ri'
import { TableShell, Table } from '../../components/ui/DataTable'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import StatusBadge from '../../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { FormField, Input } from '../../components/ui/FormField'
import Modal from '../../components/ui/Modal'
import { customersApi } from '../../lib/api'
import { formatDate, initials } from '../../lib/owner'
import { useServerList } from '../../lib/useServerList'

export default function CustomersPage() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)

  const fetchPage = useCallback((params) => customersApi.list({ ...params, search: search.trim() || undefined }), [search])
  const { rows, loading, error, setError, reload: load, pagination, meta } = useServerList(
    fetchPage,
    { search: search.trim() },
    (items) => items.map((r) => ({ ...r, id: r.tenant_customer_id })),
  )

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
      <PageHeader
        title="Customers"
        lede={`${meta.total} registered customers`}
        actions={<Button icon={RiAddLine} onClick={() => setForm({ name: '', phone: '', email: '', marketingConsent: true })}>Add customer</Button>}
      />
      {error && <ErrorState message={error.message || error} />}
      <TableShell search={search} onSearch={setSearch}>
        {rows.length === 0 ? (
          <EmptyState icon={RiUserLine} title="No customers found." />
        ) : (
          <Table cols={cols} rows={rows} pagination={pagination} onRowClick={(r) => navigate(`/app/customers/${r.tenant_customer_id}`)} />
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
