import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { RiArrowLeftLine } from 'react-icons/ri'
import Button from '../../components/ui/Button'
import { CoverImageField, FormField, Input, Select, Textarea } from '../../components/ui/FormField'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, branchesApi, catalogueApi, servicesApi } from '../../lib/api'
import { PACKAGE_TYPES, unwrapList } from '../../lib/owner'
import { useSession } from '../../stores/session'
import { ROLES } from '../../lib/auth'

const EMPTY = {
  name: '',
  packageType: 'wedding',
  description: '',
  price: 0,
  durationMinutes: 60,
  isPublic: true,
  serviceIds: [],
  branchId: '',
  imageUrl: '',
}

export default function PackageFormPage() {
  const { packageId } = useParams()
  const navigate = useNavigate()
  const { user } = useSession()
  const isManager = user?.role === ROLES.MANAGER
  const isNew = !packageId || packageId === 'new'
  const [form, setForm] = useState(EMPTY)
  const [services, setServices] = useState([])
  const [branches, setBranches] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    try {
      const [svc, branchRes, pkg] = await Promise.all([
        servicesApi.list({ limit: 100, activeOnly: true }),
        branchesApi.list({ limit: 100 }),
        isNew ? null : catalogueApi.get(packageId),
      ])
      const branchList = unwrapList(branchRes)
      setServices(unwrapList(svc))
      setBranches(branchList)
      if (pkg) {
        setForm({
          ...EMPTY,
          ...pkg,
          packageType: pkg.package_type || 'other',
          durationMinutes: pkg.duration_minutes || 60,
          isPublic: Boolean(pkg.is_public),
          imageUrl: pkg.image_url || '',
          branchId: pkg.branch_id || '',
          serviceIds: (pkg.items || []).map((item) => item.service_id),
          description: pkg.description || '',
          price: pkg.price ?? 0,
          name: pkg.name || '',
        })
      } else {
        setForm((current) => ({
          ...current,
          branchId: current.branchId || (isManager ? (branchList[0]?.branch_id || '') : ''),
        }))
      }
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load package')
    } finally {
      setLoading(false)
    }
  }, [isManager, isNew, packageId])

  useEffect(() => { load() }, [load])

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const body = {
        name: form.name,
        packageType: form.packageType,
        description: form.description || undefined,
        imageUrl: form.imageUrl || null,
        price: Number(form.price),
        durationMinutes: Number(form.durationMinutes) || undefined,
        isPublic: Boolean(form.isPublic),
        serviceIds: form.serviceIds,
        branchId: form.branchId || (isManager ? undefined : null),
      }
      if (isNew) {
        const created = await catalogueApi.create(body)
        navigate(`/app/packages/${created.packageId}`, { replace: true })
      } else {
        await catalogueApi.update(packageId, body)
        await load()
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save package')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <LoadingState label={isNew ? 'Loading package form…' : 'Loading package…'} />
  if (error && !isNew && !form.name) return <ErrorState message={error} />

  return (
    <div className="mx-auto max-w-full space-y-2">
      <Button variant="ghost" icon={RiArrowLeftLine} onClick={() => navigate('/app/packages')}>Back</Button>
      <div>
        <h1 className="text-xl font-bold text-white">{isNew ? 'Add package' : 'Edit package'}</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Tick the services included in this bundle. The photo appears on the public website.
        </p>
      </div>
      {error && <ErrorState message={error} />}
      <form className="dashboard-card space-y-4 p-5" onSubmit={save}>
        <FormField label="Name" required>
          <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        </FormField>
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
        <CoverImageField
          value={form.imageUrl}
          onChange={(imageUrl) => setForm({ ...form, imageUrl })}
          onError={setError}
        />
        <FormField label="Description">
          <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Price (KES)">
            <Input type="number" min="0" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
          </FormField>
          <FormField label="Duration (min)">
            <Input type="number" min="5" value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })} />
          </FormField>
        </div>
        <FormField label="Included services" hint="These names appear under the package on the website.">
          <div className="max-h-56 space-y-1 overflow-y-auto rounded-xl border border-slate-800 p-3">
            {services.length === 0 ? (
              <p className="text-sm text-slate-500">Add services first, then tick them here.</p>
            ) : services.map((s) => (
              <label key={s.service_id} className="flex items-center gap-2 text-sm text-slate-300">
                <input
                  type="checkbox"
                  checked={form.serviceIds.includes(s.service_id)}
                  onChange={(e) => setForm({
                    ...form,
                    serviceIds: e.target.checked
                      ? [...form.serviceIds, s.service_id]
                      : form.serviceIds.filter((id) => id !== s.service_id),
                  })}
                />
                {s.name}
              </label>
            ))}
          </div>
        </FormField>
        <label className="flex items-center gap-2 text-sm text-slate-300">
          <input type="checkbox" checked={form.isPublic} onChange={(e) => setForm({ ...form, isPublic: e.target.checked })} />
          Visible on the public website
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={() => navigate('/app/packages')}>Cancel</Button>
          <Button type="submit" loading={busy}>{isNew ? 'Add package' : 'Save changes'}</Button>
        </div>
      </form>
    </div>
  )
}
