import { useCallback, useEffect, useState } from 'react'
import Button from '../../components/ui/Button'
import { FormField, Input } from '../../components/ui/FormField'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, tenantsApi } from '../../lib/api'
import { initials } from '../../lib/owner'

const FALLBACK_PRIMARY = '#4c1d95'
const FALLBACK_SECONDARY = '#c9a227'

export default function SettingsPage() {
  const [form, setForm] = useState(null)
  const [error, setError] = useState(null)
  const [saved, setSaved] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const tenant = await tenantsApi.me()
      setForm({
        name: tenant.name || '',
        primaryColor: tenant.primary_color || FALLBACK_PRIMARY,
        secondaryColor: tenant.secondary_color || FALLBACK_SECONDARY,
        defaultTimezone: tenant.default_timezone || 'Africa/Nairobi',
      })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load salon settings')
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setSaved(null)
    try {
      await tenantsApi.updateMe({
        name: form.name,
        primaryColor: form.primaryColor,
        secondaryColor: form.secondaryColor,
        defaultTimezone: form.defaultTimezone,
      })
      setSaved('Brand colours saved. Staff ID cards will use these.')
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save settings')
    } finally {
      setBusy(false)
    }
  }

  if (!form && !error) return <LoadingState label="Loading salon settings…" />
  if (error && !form) return <ErrorState message={error} />

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h1 className="text-xl font-bold text-white">Salon branding</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          These colours are stored for this salon only. Staff ID cards and the future public site use them so tenants do not share a look.
        </p>
      </div>
      {error && <ErrorState message={error} />}
      {saved && <p className="text-sm text-emerald-400">{saved}</p>}
      <form className="space-y-5 bg-slate-900 border border-slate-800 rounded-2xl p-5" onSubmit={save}>
        <FormField label="Salon name" required>
          <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Primary colour" hint="ID card header and footer.">
            <Input type="color" value={form.primaryColor} onChange={(e) => setForm({ ...form, primaryColor: e.target.value })} className="h-11 p-1" />
          </FormField>
          <FormField label="Secondary colour" hint="Accent ring and highlights.">
            <Input type="color" value={form.secondaryColor} onChange={(e) => setForm({ ...form, secondaryColor: e.target.value })} className="h-11 p-1" />
          </FormField>
        </div>
        <FormField label="Timezone">
          <Input value={form.defaultTimezone} onChange={(e) => setForm({ ...form, defaultTimezone: e.target.value })} />
        </FormField>
        <div className="rounded-2xl overflow-hidden border border-slate-800">
          <div className="px-5 py-4 text-center" style={{ background: form.primaryColor, color: form.secondaryColor }}>
            <p className="text-xs tracking-[0.2em] font-semibold">{form.name || 'SALON'}</p>
            <p className="text-[10px] tracking-widest opacity-80 mt-1">STAFF IDENTITY</p>
          </div>
          <div className="px-5 py-5 flex items-center gap-3 bg-slate-950">
            <div
              className="w-12 h-12 rounded-full flex items-center justify-center text-sm font-bold text-white"
              style={{ background: form.primaryColor, border: `2px solid ${form.secondaryColor}` }}
            >
              {initials(form.name || 'Salon')}
            </div>
            <div>
              <p className="text-sm text-white">Preview</p>
              <p className="text-xs text-slate-500">Initials show when a staff photo is not added.</p>
            </div>
          </div>
        </div>
        <div className="flex justify-end">
          <Button type="submit" loading={busy}>Save branding</Button>
        </div>
      </form>
    </div>
  )
}
