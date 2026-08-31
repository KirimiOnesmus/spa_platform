import { useCallback, useEffect, useState } from 'react'
import { RiAddLine, RiGiftLine } from 'react-icons/ri'
import { TableShell, Table } from '../../components/ui/DataTable'
import Button from '../../components/ui/Button'
import StatusBadge from '../../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { FormField, Input, Select, Textarea } from '../../components/ui/FormField'
import Modal from '../../components/ui/Modal'
import { ApiError, branchesApi, catalogueApi, servicesApi } from '../../lib/api'
import { PACKAGE_TYPES, labelize, money, readCoverImage, unwrapList } from '../../lib/owner'
import { useSession } from '../../stores/session'
import { ROLES } from '../../lib/auth'

const EMPTY = { name: '', packageType: 'wedding', description: '', price: 0, durationMinutes: 60, isPublic: true, serviceIds: [], branchId: '', imageUrl: '' }

export default function PackagesPage() {
  const { user } = useSession()
  const isManager = user?.role === ROLES.MANAGER
  const [rows, setRows] = useState([])
  const [services, setServices] = useState([])
  const [branches, setBranches] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const [list, svc, branchRes] = await Promise.all([
        catalogueApi.list({ limit: 100, activeOnly: false }),
        servicesApi.list({ limit: 100, activeOnly: true }),
        branchesApi.list({ limit: 100 }),
      ])
      setRows(unwrapList(list).map((r) => ({ ...r, id: r.package_id })))
      setServices(unwrapList(svc))
      setBranches(unwrapList(branchRes))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load packages')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  function openCreate() {
    setForm({ ...EMPTY, branchId: branches[0]?.branch_id || '' })
  }

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    try {
      const body = {
        name: form.name,
        packageType: form.packageType,
        description: form.description || undefined,
        imageUrl: form.imageUrl || undefined,
        price: Number(form.price),
        durationMinutes: Number(form.durationMinutes) || undefined,
        isPublic: Boolean(form.isPublic),
        serviceIds: form.serviceIds,
        branchId: form.branchId || (isManager ? undefined : null),
      }
      if (form.package_id) await catalogueApi.update(form.package_id, body)
      else await catalogueApi.create(body)
      setForm(null)
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save package')
    } finally {
      setBusy(false)
    }
  }

  const filtered = rows.filter((r) => r.name.toLowerCase().includes(search.toLowerCase()) || String(r.package_type || '').includes(search.toLowerCase()))
  const cols = [
    { key: 'image', label: '', render: (r) => r.image_url ? <img src={r.image_url} alt="" className="h-10 w-14 rounded-lg object-cover" /> : <span className="h-10 w-14 rounded-lg bg-slate-800 inline-block" /> },
    { key: 'name', label: 'Package', render: (r) => <span className="font-medium text-slate-200">{r.name}</span> },
    { key: 'type', label: 'Type', render: (r) => labelize(r.package_type) },
    { key: 'branch', label: 'Branch', render: (r) => r.branch_name || 'All branches' },
    { key: 'price', label: 'Price', render: (r) => <span className="text-emerald-400">{money(r.price)}</span> },
    { key: 'public', label: 'Public', render: (r) => r.is_public ? 'Yes' : 'No' },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.is_active ? 'Active' : 'Inactive'} /> },
    { key: 'actions', label: '', render: (r) => (
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); setForm({
          ...EMPTY,
          ...r,
          packageType: r.package_type || 'other',
          durationMinutes: r.duration_minutes || 60,
          isPublic: Boolean(r.is_public),
          imageUrl: r.image_url || '',
          branchId: r.branch_id || '',
          serviceIds: [],
        }) }}>Edit</Button>
        {r.is_active && <Button size="sm" variant="danger" onClick={async (e) => { e.stopPropagation(); await catalogueApi.deactivate(r.package_id); load() }}>Hide</Button>}
      </div>
    ) },
  ]

  if (loading) return <LoadingState label="Loading packages…" />

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Packages</h1>
          <p className="text-sm text-slate-500 mt-0.5">Wedding, ruracio and other bundles. The photo appears on the public website.</p>
        </div>
        <Button icon={RiAddLine} onClick={openCreate}>Add package</Button>
      </div>
      {error && <ErrorState message={error} />}
      <TableShell search={search} onSearch={setSearch}>
        {filtered.length === 0 ? <EmptyState icon={RiGiftLine} title="No packages yet." /> : <Table cols={cols} rows={filtered} />}
      </TableShell>
      {form && (
        <Modal title={form.package_id ? 'Edit package' : 'Add package'} eyebrow="Catalogue" wide onClose={() => setForm(null)}>
          <form className="space-y-4" onSubmit={save}>
            <FormField label="Name" required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Package type" required>
                <Select value={form.packageType} onChange={(e) => setForm({ ...form, packageType: e.target.value })}>
                  {PACKAGE_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </Select>
              </FormField>
              <FormField label="Branch" required={isManager} hint={isManager ? 'You can only add for your assigned branches.' : 'Leave empty for every branch.'}>
                <Select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })} required={isManager}>
                  {!isManager && <option value="">All branches</option>}
                  {branches.map((b) => <option key={b.branch_id} value={b.branch_id}>{b.name}</option>)}
                </Select>
              </FormField>
            </div>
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
              <FormField label="Price (KES)"><Input type="number" min="0" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></FormField>
              <FormField label="Duration (min)"><Input type="number" min="5" value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })} /></FormField>
            </div>
            <FormField label="Included services">
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {services.map((s) => (
                  <label key={s.service_id} className="flex items-center gap-2 text-sm text-slate-300">
                    <input type="checkbox" checked={form.serviceIds.includes(s.service_id)} onChange={(e) => setForm({
                      ...form,
                      serviceIds: e.target.checked ? [...form.serviceIds, s.service_id] : form.serviceIds.filter((id) => id !== s.service_id),
                    })} />
                    {s.name}
                  </label>
                ))}
              </div>
            </FormField>
            <label className="flex items-center gap-2 text-sm text-slate-300">
              <input type="checkbox" checked={form.isPublic} onChange={(e) => setForm({ ...form, isPublic: e.target.checked })} />
              Visible on the public website
            </label>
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
