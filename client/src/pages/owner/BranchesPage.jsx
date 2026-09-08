import { useCallback, useEffect, useState } from 'react'
import { RiAddLine, RiBuildingLine, RiEditLine, RiMapPinLine } from 'react-icons/ri'
import Button from '../../components/ui/Button'
import StatusBadge from '../../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { CoverImageField, FormField, Input, Select, Textarea } from '../../components/ui/FormField'
import { OpeningHoursEditor } from '../../components/ui/OpeningHoursEditor'
import Modal from '../../components/ui/Modal'
import { ApiError, branchesApi } from '../../lib/api'
import { unwrapList } from '../../lib/owner'
import { defaultOpeningHours, parseOpeningHours } from '../../lib/openingHours'
import { notifyError, notifySuccess } from '../../lib/toast'

const EMPTY = {
  name: '',
  locationType: 'branch',
  address: '',
  town: '',
  phone: '',
  email: '',
  description: '',
  imageUrl: '',
  timezone: 'Africa/Nairobi',
  isPublic: true,
  openingHours: defaultOpeningHours(),
}

function formFromBranch(branch) {
  return {
    ...EMPTY,
    ...branch,
    locationType: branch.location_type || branch.locationType || 'branch',
    town: branch.town || '',
    description: branch.description || '',
    imageUrl: branch.image_url || branch.imageUrl || '',
    isPublic: Boolean(branch.is_public ?? branch.isPublic),
    openingHours: parseOpeningHours(branch.opening_hours || branch.openingHours),
  }
}

function locationLabel(type) {
  if (type === 'main') return 'Main branch'
  if (type === 'warehouse') return 'Warehouse'
  return 'Branch'
}

export default function BranchesPage() {
  const [branches, setBranches] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    try {
      const res = await branchesApi.list({ limit: 100 })
      setBranches(unwrapList(res))
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Could not load branches'
      setError(message)
      notifyError(message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const type = form.locationType
      const body = {
        name: form.name,
        locationType: type,
        address: form.address || undefined,
        town: form.town || undefined,
        phone: form.phone || undefined,
        email: form.email || undefined,
        description: form.description || undefined,
        imageUrl: form.imageUrl || null,
        openingHours: form.openingHours,
        timezone: form.timezone,
        isPublic: type === 'warehouse' ? false : Boolean(form.isPublic),
      }
      if (form.branch_id) await branchesApi.update(form.branch_id, body)
      else await branchesApi.create(body)
      notifySuccess(form.branch_id ? 'Branch updated' : 'Branch added')
      setForm(null)
      await load()
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Could not save branch'
      setError(message)
      notifyError(message)
    } finally {
      setBusy(false)
    }
  }

  function setLocationType(locationType) {
    setForm((prev) => ({
      ...prev,
      locationType,
      isPublic: locationType === 'warehouse' ? false : prev.isPublic,
    }))
  }

  if (loading) return <LoadingState label="Loading branches…" />

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Branches</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {branches.length} locations. Mark one as the main branch for the public website. Warehouses stay off the public site.
          </p>
        </div>
        <Button icon={RiAddLine} onClick={() => setForm({ ...EMPTY, openingHours: defaultOpeningHours() })}>Add Branch</Button>
      </div>

      {error && <ErrorState message={error} />}

      {branches.length === 0 ? (
        <EmptyState icon={RiBuildingLine} title="No branches yet." body="Add a location. It will be ready for the public site once you publish it." />
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {branches.map((b) => {
            const verified = b.payment_verification_status === 'verified'
            const type = b.location_type
            return (
              <div key={b.branch_id} className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
                {b.image_url ? (
                  <img src={b.image_url} alt="" className="h-28 w-full object-cover" />
                ) : null}
                <div className="p-5">
                  <div className="flex items-start justify-between mb-4">
                    <div className="w-10 h-10 bg-indigo-500/10 border border-indigo-500/20 rounded-xl flex items-center justify-center">
                      <RiBuildingLine className="text-indigo-400 text-lg" />
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={b.is_active ? 'Active' : 'Inactive'} />
                      <button type="button" aria-label={`Edit ${b.name}`} className="p-1.5 rounded-lg text-slate-600 hover:text-indigo-400 hover:bg-indigo-500/10" onClick={() => setForm(formFromBranch(b))}>
                        <RiEditLine />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold text-white">{b.name}</h3>
                    <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] uppercase tracking-wide text-slate-400">
                      {locationLabel(type)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 flex items-center gap-1 mt-1">
                    <RiMapPinLine /> {[b.town, b.address].filter(Boolean).join(' · ') || 'No address'}
                  </p>
                  {b.description ? (
                    <p className="text-xs text-slate-500 mt-2 line-clamp-2">{b.description}</p>
                  ) : null}
                  <div className="mt-4 pt-4 border-t border-slate-800 grid grid-cols-2 gap-3">
                    <div>
                      <p className="text-xs text-slate-600">Phone</p>
                      <p className="text-sm text-slate-300 font-medium">{b.phone || '—'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-600">Public site</p>
                      <p className="text-sm text-slate-300 font-medium">{type === 'warehouse' ? 'Warehouse' : b.is_public ? 'Visible' : 'Hidden'}</p>
                    </div>
                    <div className="col-span-2">
                      <p className="text-xs text-slate-600 mb-1">Payments</p>
                      <StatusBadge status={verified ? 'verified' : 'unverified'} />
                      <p className="text-xs text-slate-500 mt-1">
                        {verified
                          ? `${b.payment_provider} · ${b.payment_account_name}`
                          : 'Waiting for platform admin to configure this branch.'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {form && (
        <Modal wide title={form.branch_id ? `Edit ${form.name}` : 'Add branch'} eyebrow="Locations" onClose={() => setForm(null)}>
          <form className="space-y-4" onSubmit={save}>
            <CoverImageField
              label="Branch banner"
              hint="Shown on the public website branch cards and details page."
              value={form.imageUrl}
              onChange={(imageUrl) => setForm({ ...form, imageUrl })}
              onError={notifyError}
            />
            <FormField label="Name" required>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </FormField>
            <FormField label="Type" hint="Only one main branch is featured as the salon headquarters. Warehouses never appear on the public site.">
              <Select value={form.locationType} onChange={(e) => setLocationType(e.target.value)}>
                <option value="main">Main branch</option>
                <option value="branch">Branch</option>
                <option value="warehouse">Warehouse</option>
              </Select>
            </FormField>
            <FormField label="Town" hint="City or town used to group locations on the public website.">
              <Input value={form.town || ''} onChange={(e) => setForm({ ...form, town: e.target.value })} placeholder="Nairobi" />
            </FormField>
            <FormField label="Address">
              <Textarea value={form.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </FormField>
            <FormField label="Description" hint="Shown on the public branch page.">
              <Textarea value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={4} />
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Phone"><Input value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></FormField>
              <FormField label="Email"><Input type="email" value={form.email || ''} onChange={(e) => setForm({ ...form, email: e.target.value })} /></FormField>
            </div>
            <FormField label="Opening hours" hint="These hours appear on the public website. Staff schedules still control bookable slots.">
              <OpeningHoursEditor value={form.openingHours} onChange={(openingHours) => setForm({ ...form, openingHours })} />
            </FormField>
            {form.locationType !== 'warehouse' && (
              <label className="flex items-center gap-2 text-sm text-slate-300">
                <input type="checkbox" checked={Boolean(form.isPublic)} onChange={(e) => setForm({ ...form, isPublic: e.target.checked })} />
                Show on the public website
              </label>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setForm(null)}>Cancel</Button>
              <Button type="submit" loading={busy}>Save branch</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
