import { useCallback, useEffect, useState } from 'react'
import { RiAddLine, RiBuildingLine, RiEditLine, RiMapPinLine } from 'react-icons/ri'
import Button from '../../components/ui/Button'
import StatusBadge from '../../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { FormField, Input, Select, Textarea } from '../../components/ui/FormField'
import Modal from '../../components/ui/Modal'
import { ApiError, branchesApi } from '../../lib/api'
import { unwrapList } from '../../lib/owner'

const EMPTY = {
  name: '',
  locationType: 'branch',
  address: '',
  phone: '',
  email: '',
  timezone: 'Africa/Nairobi',
  isPublic: true,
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
      setError(err instanceof ApiError ? err.message : 'Could not load branches')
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
      const body = {
        name: form.name,
        locationType: form.locationType,
        address: form.address || undefined,
        phone: form.phone || undefined,
        email: form.email || undefined,
        timezone: form.timezone,
        isPublic: form.isPublic,
      }
      if (form.branch_id) await branchesApi.update(form.branch_id, body)
      else await branchesApi.create(body)
      setForm(null)
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save branch')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <LoadingState label="Loading branches…" />

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Branches</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {branches.length} locations. Payment setup is done by the platform admin — new branches start as not verified.
          </p>
        </div>
        <Button icon={RiAddLine} onClick={() => setForm({ ...EMPTY })}>Add Branch</Button>
      </div>

      {error && <ErrorState message={error} />}

      {branches.length === 0 ? (
        <EmptyState icon={RiBuildingLine} title="No branches yet." body="Add a location. It will be ready for the public site once you publish it." />
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {branches.map((b) => {
            const verified = b.payment_verification_status === 'verified'
            return (
              <div key={b.branch_id} className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                <div className="flex items-start justify-between mb-4">
                  <div className="w-10 h-10 bg-indigo-500/10 border border-indigo-500/20 rounded-xl flex items-center justify-center">
                    <RiBuildingLine className="text-indigo-400 text-lg" />
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={b.is_active ? 'Active' : 'Inactive'} />
                    <button type="button" aria-label={`Edit ${b.name}`} className="p-1.5 rounded-lg text-slate-600 hover:text-indigo-400 hover:bg-indigo-500/10" onClick={() => setForm({ ...EMPTY, ...b, isPublic: Boolean(b.is_public) })}>
                      <RiEditLine />
                    </button>
                  </div>
                </div>
                <h3 className="font-bold text-white">{b.name}</h3>
                <p className="text-xs text-slate-500 flex items-center gap-1 mt-1">
                  <RiMapPinLine /> {b.address || 'No address'}
                </p>
                <div className="mt-4 pt-4 border-t border-slate-800 grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-xs text-slate-600">Phone</p>
                    <p className="text-sm text-slate-300 font-medium">{b.phone || '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-600">Public site</p>
                    <p className="text-sm text-slate-300 font-medium">{b.is_public ? 'Visible' : 'Hidden'}</p>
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
            )
          })}
        </div>
      )}

      {form && (
        <Modal title={form.branch_id ? `Edit ${form.name}` : 'Add branch'} eyebrow="Locations" onClose={() => setForm(null)}>
          <form className="space-y-4" onSubmit={save}>
            <FormField label="Name" required>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </FormField>
            <FormField label="Type">
              <Select value={form.locationType || form.location_type} onChange={(e) => setForm({ ...form, locationType: e.target.value })}>
                <option value="branch">Branch</option>
                <option value="warehouse">Warehouse</option>
              </Select>
            </FormField>
            <FormField label="Address">
              <Textarea value={form.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Phone"><Input value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></FormField>
              <FormField label="Email"><Input type="email" value={form.email || ''} onChange={(e) => setForm({ ...form, email: e.target.value })} /></FormField>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-300">
              <input type="checkbox" checked={Boolean(form.isPublic)} onChange={(e) => setForm({ ...form, isPublic: e.target.checked })} />
              Show on the public website when it is launched
            </label>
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
