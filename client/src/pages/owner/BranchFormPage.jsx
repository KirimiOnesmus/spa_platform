import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { RiArrowLeftLine } from 'react-icons/ri'
import Button from '../../components/ui/Button'
import { CoverImageField, FormField, Input, Select, Textarea } from '../../components/ui/FormField'
import { OpeningHoursEditor } from '../../components/ui/OpeningHoursEditor'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, branchesApi } from '../../lib/api'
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

export default function BranchFormPage() {
  const { branchId } = useParams()
  const navigate = useNavigate()
  const isNew = !branchId || branchId === 'new'
  const [form, setForm] = useState({ ...EMPTY, openingHours: defaultOpeningHours() })
  const [loading, setLoading] = useState(!isNew)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    if (isNew) return
    try {
      const branch = await branchesApi.get(branchId)
      setForm(formFromBranch(branch))
      setError(null)
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Could not load branch'
      setError(message)
      notifyError(message)
    } finally {
      setLoading(false)
    }
  }, [branchId, isNew])

  useEffect(() => { load() }, [load])

  function setLocationType(locationType) {
    setForm((prev) => ({
      ...prev,
      locationType,
      isPublic: locationType === 'warehouse' ? false : prev.isPublic,
    }))
  }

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
      if (isNew) await branchesApi.create(body)
      else await branchesApi.update(branchId, body)
      notifySuccess(isNew ? 'Branch added' : 'Branch updated')
      navigate('/app/branches')
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Could not save branch'
      setError(message)
      notifyError(message)
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <LoadingState label="Loading branch…" />
  if (error && !isNew && !form.name) return <ErrorState message={error} />

  return (
    <div className="mx-auto max-w-full space-y-4">
      <Button variant="ghost" icon={RiArrowLeftLine} onClick={() => navigate('/app/branches')}>Back</Button>
      <div>
        <h1 className="text-xl font-bold text-white">{isNew ? 'Add branch' : `Edit ${form.name || 'branch'}`}</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Banner, town, description, and hours appear on the public website. Warehouses stay off the public site.
        </p>
      </div>
      {error && <ErrorState message={error} />}
      <form className="space-y-4" onSubmit={save}>
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(20rem,0.9fr)]">
          <section className="dashboard-card space-y-4 p-5">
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
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Phone"><Input value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></FormField>
              <FormField label="Email"><Input type="email" value={form.email || ''} onChange={(e) => setForm({ ...form, email: e.target.value })} /></FormField>
            </div>
            {form.locationType !== 'warehouse' && (
              <label className="flex items-center gap-2 text-sm text-slate-300">
                <input type="checkbox" checked={Boolean(form.isPublic)} onChange={(e) => setForm({ ...form, isPublic: e.target.checked })} />
                Show on the public website
              </label>
            )}
          </section>
          <section className="dashboard-card space-y-4 p-5">
            <FormField label="Opening hours" hint="These hours appear on the public website. Staff schedules still control bookable slots.">
              <OpeningHoursEditor value={form.openingHours} onChange={(openingHours) => setForm({ ...form, openingHours })} />
            </FormField>
          </section>
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => navigate('/app/branches')}>Cancel</Button>
          <Button type="submit" loading={busy}>{isNew ? 'Add branch' : 'Save branch'}</Button>
        </div>
      </form>
    </div>
  )
}
