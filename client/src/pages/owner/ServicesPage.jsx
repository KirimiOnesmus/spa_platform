import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RiAddLine, RiScissorsLine } from 'react-icons/ri'
import { TableShell, Table } from '../../components/ui/DataTable'
import StatusBadge from '../../components/ui/StatusBadge'
import Button from '../../components/ui/Button'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { FormField, Input, Select, Textarea } from '../../components/ui/FormField'
import Modal from '../../components/ui/Modal'
import { ApiError, branchesApi, servicesApi } from '../../lib/api'
import { money, readCoverImage, unwrapList } from '../../lib/owner'
import { useSession } from '../../stores/session'
import { ROLES } from '../../lib/auth'

const EMPTY = { name: '', categoryId: '', description: '', durationMinutes: 60, basePrice: 0, depositRequired: false, depositAmount: 0, imageUrl: '', branchIds: [] }

export default function ServicesPage() {
  const navigate = useNavigate()
  const { user } = useSession()
  const isManager = user?.role === ROLES.MANAGER
  const [rows, setRows] = useState([])
  const [categories, setCategories] = useState([])
  const [branches, setBranches] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const [list, cats, branchRes] = await Promise.all([
        servicesApi.list({ limit: 100, activeOnly: false }),
        servicesApi.listCategories(),
        branchesApi.list({ limit: 100 }),
      ])
      setRows(unwrapList(list).map((r) => ({ ...r, id: r.service_id })))
      setCategories(Array.isArray(cats) ? cats : cats?.data ?? [])
      setBranches(unwrapList(branchRes))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load services')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return rows
    return rows.filter((r) => [r.name, r.category_name].some((v) => String(v || '').toLowerCase().includes(q)))
  }, [rows, search])

  function openCreate() {
    setForm({ ...EMPTY, branchIds: isManager && branches[0] ? [branches[0].branch_id] : [] })
  }

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    try {
      const body = {
        name: form.name,
        categoryId: form.categoryId || undefined,
        description: form.description || undefined,
        imageUrl: form.imageUrl || undefined,
        durationMinutes: Number(form.durationMinutes),
        basePrice: Number(form.basePrice),
        depositRequired: Boolean(form.depositRequired),
        depositAmount: form.depositRequired ? Number(form.depositAmount) : undefined,
        branchIds: form.service_id ? undefined : form.branchIds,
      }
      if (form.service_id) await servicesApi.update(form.service_id, body)
      else await servicesApi.create(body)
      setForm(null)
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save service')
    } finally {
      setBusy(false)
    }
  }

  const cols = [
    { key: 'image', label: '', render: (r) => r.image_url ? <img src={r.image_url} alt="" className="h-10 w-14 rounded-lg object-cover" /> : <span className="h-10 w-14 rounded-lg bg-slate-800 inline-block" /> },
    { key: 'name', label: 'Service', render: (r) => <span className="font-medium text-slate-200">{r.name}</span> },
    { key: 'category', label: 'Category', render: (r) => r.category_name || '—' },
    { key: 'duration', label: 'Duration', render: (r) => `${r.duration_minutes} min` },
    { key: 'price', label: 'Price', render: (r) => <span className="text-emerald-400">{money(r.base_price)}</span> },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.is_active ? 'Active' : 'Inactive'} /> },
  ]

  if (loading) return <LoadingState label="Loading services…" />

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Services</h1>
          <p className="text-sm text-slate-500 mt-0.5">Deactivating hides a service but keeps history. The image is used on the public website.</p>
        </div>
        <Button icon={RiAddLine} onClick={openCreate}>Add Service</Button>
      </div>
      {error && <ErrorState message={error} />}
      <TableShell search={search} onSearch={setSearch}>
        {filtered.length === 0 ? (
          <EmptyState icon={RiScissorsLine} title="No services found." />
        ) : (
          <Table cols={cols} rows={filtered} onRowClick={(r) => navigate(`/app/services/${r.service_id}`)} />
        )}
      </TableShell>
      {form && (
        <Modal title={form.service_id ? 'Edit service' : 'Add service'} eyebrow="Catalogue" onClose={() => setForm(null)}>
          <form className="space-y-4" onSubmit={save}>
            <FormField label="Name" required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></FormField>
            <FormField label="Category">
              <Select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
                <option value="">None</option>
                {categories.map((c) => <option key={c.category_id} value={c.category_id}>{c.name}</option>)}
              </Select>
            </FormField>
            <FormField label="Website image" hint="Placeholder shown on the public catalogue.">
              <input type="file" accept="image/*" onChange={async (e) => {
                const file = e.target.files?.[0]
                if (!file) return
                try { setForm({ ...form, imageUrl: await readCoverImage(file) }) }
                catch { setError('Could not read that image') }
              }} />
              {form.imageUrl && <img src={form.imageUrl} alt="" className="mt-2 h-24 w-40 rounded-xl object-cover" />}
            </FormField>
            <FormField label="Description"><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Duration (min)"><Input type="number" min="5" value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })} /></FormField>
              <FormField label="Price (KES)"><Input type="number" min="0" value={form.basePrice} onChange={(e) => setForm({ ...form, basePrice: e.target.value })} /></FormField>
            </div>
            {!form.service_id && (
              <FormField label="Offer at branches" required={isManager} hint={isManager ? 'You can only add services to your assigned branches.' : 'Pick the branches that should offer this service.'}>
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {branches.map((b) => (
                    <label key={b.branch_id} className="flex items-center gap-2 text-sm text-slate-300">
                      <input
                        type="checkbox"
                        checked={form.branchIds.includes(b.branch_id)}
                        onChange={(e) => setForm({
                          ...form,
                          branchIds: e.target.checked
                            ? [...form.branchIds, b.branch_id]
                            : form.branchIds.filter((id) => id !== b.branch_id),
                        })}
                      />
                      {b.name}
                    </label>
                  ))}
                </div>
              </FormField>
            )}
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
