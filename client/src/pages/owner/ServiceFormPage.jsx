import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RiArrowLeftLine } from 'react-icons/ri'
import Button from '../../components/ui/Button'
import { CoverImageField, FormField, Input, Select, Textarea } from '../../components/ui/FormField'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, branchesApi, servicesApi } from '../../lib/api'
import { unwrapList } from '../../lib/owner'
import { useSession } from '../../stores/session'
import { ROLES } from '../../lib/auth'

const EMPTY = {
  name: '',
  categoryId: '',
  description: '',
  durationMinutes: 60,
  basePrice: 0,
  depositRequired: false,
  depositAmount: 0,
  imageUrl: '',
  branchIds: [],
}

export default function ServiceFormPage() {
  const navigate = useNavigate()
  const { user } = useSession()
  const isManager = user?.role === ROLES.MANAGER
  const [form, setForm] = useState(EMPTY)
  const [categories, setCategories] = useState([])
  const [branches, setBranches] = useState([])
  const [categoryForm, setCategoryForm] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    try {
      const [cats, branchRes] = await Promise.all([
        servicesApi.listCategories(),
        branchesApi.list({ limit: 100 }),
      ])
      const branchList = unwrapList(branchRes)
      setCategories(Array.isArray(cats) ? cats : cats?.data ?? [])
      setBranches(branchList)
      setForm((current) => ({
        ...current,
        branchIds: current.branchIds.length
          ? current.branchIds
          : (isManager && branchList[0] ? [branchList[0].branch_id] : current.branchIds),
      }))
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load the service form')
    } finally {
      setLoading(false)
    }
  }, [isManager])

  useEffect(() => { load() }, [load])

  async function saveCategory(event) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const data = await servicesApi.createCategory({
        name: categoryForm.name.trim(),
        description: categoryForm.description?.trim() || undefined,
      })
      await load()
      if (data?.categoryId) setForm((current) => ({ ...current, categoryId: data.categoryId }))
      setCategoryForm(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save category')
    } finally {
      setBusy(false)
    }
  }

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const created = await servicesApi.create({
        name: form.name,
        categoryId: form.categoryId || undefined,
        description: form.description || undefined,
        imageUrl: form.imageUrl || null,
        durationMinutes: Number(form.durationMinutes),
        basePrice: Number(form.basePrice),
        depositRequired: Boolean(form.depositRequired),
        depositAmount: form.depositRequired ? Number(form.depositAmount) : undefined,
        branchIds: form.branchIds,
      })
      navigate(`/app/services/${created.serviceId}`, { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save service')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <LoadingState label="Loading service form…" />

  return (
    <div className="mx-auto max-w-full space-y-2">
      <Button variant="ghost" icon={RiArrowLeftLine} onClick={() => navigate('/app/services')}>Back</Button>
      <div>
        <h1 className="text-xl font-bold text-white">Add service</h1>
        <p className="mt-0.5 text-sm text-slate-500">The image and description appear on the public website.</p>
      </div>
      {error && <ErrorState message={error} />}
      {categoryForm && (
        <form className="dashboard-card space-y-3 p-5" onSubmit={saveCategory}>
          <h2 className="text-sm font-semibold text-white">New category</h2>
          <FormField label="Category name" required>
            <Input
              value={categoryForm.name}
              onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })}
              required
              minLength={2}
            />
          </FormField>
          <FormField label="Description">
            <Textarea
              value={categoryForm.description}
              onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value })}
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setCategoryForm(null)}>Cancel</Button>
            <Button type="submit" loading={busy} disabled={!categoryForm.name.trim()}>Save category</Button>
          </div>
        </form>
      )}
      <form className="dashboard-card space-y-4 p-5" onSubmit={save}>
        <FormField label="Name" required>
          <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        </FormField>
        <FormField
          label="Category"
          hint={categories.length === 0 ? 'Create a category first if you want to group this service.' : undefined}
        >
          <div className="flex gap-2">
            <Select className="flex-1" value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
              <option value="">None</option>
              {categories.map((c) => <option key={c.category_id} value={c.category_id}>{c.name}</option>)}
            </Select>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setCategoryForm(categoryForm ? null : { name: '', description: '' })}
            >
              New
            </Button>
          </div>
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
        <FormField
          label="Offer at branches"
          required={isManager}
          hint={isManager ? 'You can only add services to your assigned branches.' : 'Pick the branches that should offer this service.'}
        >
          <div className="max-h-40 space-y-1 overflow-y-auto">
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
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={() => navigate('/app/services')}>Cancel</Button>
          <Button type="submit" loading={busy}>Add service</Button>
        </div>
      </form>
    </div>
  )
}
