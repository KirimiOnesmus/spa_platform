import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { RiArrowLeftLine } from 'react-icons/ri'
import Button from '../../components/ui/Button'
import StatusBadge from '../../components/ui/StatusBadge'
import { CoverImageField, FormField, Input, Select, Textarea } from '../../components/ui/FormField'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, reportsApi, servicesApi, staffingApi } from '../../lib/api'
import { money } from '../../lib/owner'

function toForm(service) {
  return {
    name: service.name || '',
    categoryId: service.category_id || '',
    description: service.description || '',
    imageUrl: service.image_url || '',
    durationMinutes: service.duration_minutes ?? 60,
    basePrice: service.base_price ?? 0,
    depositRequired: Boolean(service.deposit_required),
    depositAmount: service.deposit_amount ?? 0,
  }
}

export default function ServiceDetailsPage() {
  const { serviceId } = useParams()
  const navigate = useNavigate()
  const [service, setService] = useState(null)
  const [categories, setCategories] = useState([])
  const [analytics, setAnalytics] = useState([])
  const [qualified, setQualified] = useState([])
  const [form, setForm] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const [s, ratings, assigned, cats] = await Promise.all([
        servicesApi.get(serviceId),
        reportsApi.getRevenueByService({}).catch(() => []),
        staffingApi.listServices({ serviceId }).catch(() => []),
        servicesApi.listCategories().catch(() => []),
      ])
      setService(s)
      setForm(toForm(s))
      const list = Array.isArray(ratings) ? ratings : ratings?.data ?? []
      setAnalytics(list.filter((row) => row.service_id === serviceId || row.service_name === s.name))
      setQualified(Array.isArray(assigned) ? assigned : assigned?.data ?? [])
      setCategories(Array.isArray(cats) ? cats : cats?.data ?? [])
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load service')
    }
  }, [serviceId])

  useEffect(() => { load() }, [load])

  async function setActive(isActive) {
    if (!isActive && !window.confirm('Hide this service? Past appointments stay in the records.')) return
    setBusy(true)
    try {
      await servicesApi.update(serviceId, { isActive })
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update service')
    } finally {
      setBusy(false)
    }
  }

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await servicesApi.update(serviceId, {
        name: form.name.trim(),
        categoryId: form.categoryId || null,
        description: form.description.trim() || null,
        imageUrl: form.imageUrl || null,
        durationMinutes: Number(form.durationMinutes),
        basePrice: Number(form.basePrice),
        depositRequired: Boolean(form.depositRequired),
        depositAmount: form.depositRequired ? Number(form.depositAmount) : 0,
      })
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save service')
    } finally {
      setBusy(false)
    }
  }

  if ((!service || !form) && !error) return <LoadingState label="Loading service…" />
  if (error && !service) return <ErrorState message={error} />

  const stats = analytics[0] || {}

  return (
    <div className="max-w-full space-y-5">
      <Button variant="ghost" icon={RiArrowLeftLine} onClick={() => navigate('/app/services')}>Back</Button>
      {error && <ErrorState message={error} />}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">{service.name}</h1>
          <p className="text-sm text-slate-500">Edit the catalogue listing used on the public website.</p>
        </div>
        <StatusBadge status={service.is_active ? 'Active' : 'Inactive'} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <form className="dashboard-card space-y-4 p-5" onSubmit={save}>
          <FormField label="Name" required>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </FormField>
          <FormField label="Category">
            <Select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
              <option value="">None</option>
              {categories.map((c) => <option key={c.category_id} value={c.category_id}>{c.name}</option>)}
            </Select>
          </FormField>
          <CoverImageField
            value={form.imageUrl}
            onChange={(imageUrl) => setForm({ ...form, imageUrl })}
            onError={setError}
          />
          <FormField label="Description">
            <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Duration (min)">
              <Input type="number" min="5" value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })} />
            </FormField>
            <FormField label="Price (KES)">
              <Input type="number" min="0" value={form.basePrice} onChange={(e) => setForm({ ...form, basePrice: e.target.value })} />
            </FormField>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={form.depositRequired}
              onChange={(e) => setForm({ ...form, depositRequired: e.target.checked })}
            />
            Deposit required
          </label>
          {form.depositRequired && (
            <FormField label="Deposit (KES)">
              <Input type="number" min="0" value={form.depositAmount} onChange={(e) => setForm({ ...form, depositAmount: e.target.value })} />
            </FormField>
          )}
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setForm(toForm(service))}>Reset</Button>
            <Button type="submit" loading={busy}>Save changes</Button>
          </div>
        </form>

        <aside className="space-y-4">
          <div className="grid gap-3">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
              <p className="text-xs text-slate-500">Price</p>
              <p className="text-lg text-white">{money(service.base_price)}</p>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
              <p className="text-xs text-slate-500">Bookings</p>
              <p className="text-lg text-white">{stats.appointment_count ?? stats.booking_count ?? '—'}</p>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
              <p className="text-xs text-slate-500">Revenue</p>
              <p className="text-lg text-emerald-400">{stats.total_revenue != null || stats.revenue != null ? money(stats.total_revenue ?? stats.revenue) : '—'}</p>
            </div>
          </div>
          {qualified.length > 0 && (
            <div className="dashboard-card p-5">
              <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">Qualified staff</p>
              <ul className="mt-2 space-y-1 text-sm text-slate-300">
                {qualified.filter((row) => row.status === 'active').map((row) => (
                  <li key={row.staff_service_id}>{row.staff_name} · {row.branch_name}</li>
                ))}
              </ul>
            </div>
          )}
          {service.is_active ? (
            <Button variant="danger" loading={busy} onClick={() => setActive(false)}>Deactivate service</Button>
          ) : (
            <Button loading={busy} onClick={() => setActive(true)}>Reactivate</Button>
          )}
        </aside>
      </div>
    </div>
  )
}
