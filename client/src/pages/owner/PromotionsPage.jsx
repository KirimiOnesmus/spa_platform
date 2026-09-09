import { useCallback, useEffect, useState } from 'react'
import { RiAddLine, RiPercentLine } from 'react-icons/ri'
import { TableShell, Table } from '../../components/ui/DataTable'
import Button from '../../components/ui/Button'
import StatusBadge from '../../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { FormField, Input, Select, Textarea } from '../../components/ui/FormField'
import Modal from '../../components/ui/Modal'
import { ApiError, promotionsApi } from '../../lib/api'
import { formatDate, unwrapList } from '../../lib/owner'

const EMPTY = {
  name: '', description: '', promoCode: '', discountType: 'percentage', discountValue: 10,
  validFrom: new Date().toISOString().slice(0, 10), validTo: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10), appliesTo: 'all',
}

export default function PromotionsPage() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await promotionsApi.list({ limit: 100 })
      setRows(unwrapList(res).map((r) => ({ ...r, id: r.promotion_id })))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load promotions')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    try {
      const body = {
        ...form,
        discountValue: Number(form.discountValue),
        validFrom: `${form.validFrom}T00:00:00.000Z`,
        validTo: `${form.validTo}T23:59:59.000Z`,
        promoCode: form.promoCode || undefined,
      }
      if (form.promotion_id) await promotionsApi.update(form.promotion_id, { name: body.name, description: body.description, discountValue: body.discountValue, validFrom: body.validFrom, validTo: body.validTo, isActive: true })
      else await promotionsApi.create(body)
      setForm(null)
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save promotion')
    } finally {
      setBusy(false)
    }
  }

  const filtered = rows.filter((r) => r.name.toLowerCase().includes(search.toLowerCase()) || String(r.promo_code || '').toLowerCase().includes(search.toLowerCase()))
  const cols = [
    { key: 'name', label: 'Promotion', priority: 'primary', mobileSlot: 'title', render: (r) => <span className="font-medium text-slate-200">{r.name}</span> },
    { key: 'value', label: 'Value', priority: 'primary', mobileSlot: 'value', align: 'right', render: (r) => r.discount_type === 'percentage' ? `${r.discount_value}%` : `KES ${r.discount_value}` },
    { key: 'status', label: 'Status', priority: 'primary', mobileSlot: 'status', render: (r) => <StatusBadge status={r.is_active ? 'Active' : 'Inactive'} /> },
    { key: 'window', label: 'Valid', priority: 'secondary', mobileSlot: 'meta', render: (r) => `${formatDate(r.valid_from)} – ${formatDate(r.valid_to)}` },
    { key: 'code', label: 'Code', priority: 'supporting', mobileSlot: 'expand', render: (r) => r.promo_code || '—' },
  ]

  if (loading) return <LoadingState label="Loading promotions…" />

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Promotions</h1>
          <p className="text-sm text-slate-500 mt-0.5">Codes and discounts. Personal customer rewards also appear here.</p>
        </div>
        <Button icon={RiAddLine} onClick={() => setForm({ ...EMPTY })}>Add promotion</Button>
      </div>
      {error && <ErrorState message={error} />}
      <TableShell search={search} onSearch={setSearch}>
        {filtered.length === 0 ? <EmptyState icon={RiPercentLine} title="No promotions yet." /> : <Table cols={cols} rows={filtered} />}
      </TableShell>
      {form && (
        <Modal title="New promotion" eyebrow="Revenue" onClose={() => setForm(null)}>
          <form className="space-y-4" onSubmit={save}>
            <FormField label="Name" required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></FormField>
            <FormField label="Promo code"><Input value={form.promoCode} onChange={(e) => setForm({ ...form, promoCode: e.target.value.toUpperCase() })} /></FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Type">
                <Select value={form.discountType} onChange={(e) => setForm({ ...form, discountType: e.target.value })}>
                  <option value="percentage">Percentage</option>
                  <option value="fixed">Fixed</option>
                </Select>
              </FormField>
              <FormField label="Value"><Input type="number" min="0" value={form.discountValue} onChange={(e) => setForm({ ...form, discountValue: e.target.value })} /></FormField>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="From"><Input type="date" value={form.validFrom} onChange={(e) => setForm({ ...form, validFrom: e.target.value })} /></FormField>
              <FormField label="To"><Input type="date" value={form.validTo} onChange={(e) => setForm({ ...form, validTo: e.target.value })} /></FormField>
            </div>
            <FormField label="Description"><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></FormField>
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
