import { useCallback, useEffect, useState } from 'react'
import Button from '../../components/ui/Button'
import { FormField, Input, Select, Textarea } from '../../components/ui/FormField'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, aiApi, conversationsApi, tenantsApi } from '../../lib/api'
import { initials } from '../../lib/owner'

const FALLBACK_PRIMARY = '#4c1d95'
const FALLBACK_SECONDARY = '#c9a227'

export default function SettingsPage() {
  const [form, setForm] = useState(null)
  const [channels, setChannels] = useState(null)
  const [whatsapp, setWhatsapp] = useState({
    phoneNumberId: '',
    accessToken: '',
    appSecret: '',
    wabaId: '',
    displayNumber: '',
    enabled: true,
  })
  const [websiteEnabled, setWebsiteEnabled] = useState(false)
  const [websiteOrigin, setWebsiteOrigin] = useState('')
  const [assistant, setAssistant] = useState({
    greeting: '',
    tone: 'friendly',
    publicDescription: '',
  })
  const [error, setError] = useState(null)
  const [saved, setSaved] = useState(null)
  const [busy, setBusy] = useState(false)
  const [channelBusy, setChannelBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const tenant = await tenantsApi.me()
      setForm({
        name: tenant.name || '',
        primaryColor: tenant.primary_color || FALLBACK_PRIMARY,
        secondaryColor: tenant.secondary_color || FALLBACK_SECONDARY,
        defaultTimezone: tenant.default_timezone || 'Africa/Nairobi',
      })
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load salon settings')
    }
    try {
      const config = await aiApi.getConfig()
      setAssistant({
        greeting: config?.greeting || '',
        tone: config?.tone || 'friendly',
        publicDescription: config?.publicDescription || '',
      })
    } catch {
      setAssistant({ greeting: '', tone: 'friendly', publicDescription: '' })
    }
    try {
      const channelConfig = await conversationsApi.channels()
      setChannels(channelConfig)
      setWhatsapp((prev) => ({
        ...prev,
        phoneNumberId: channelConfig?.whatsapp?.phoneNumberId || prev.phoneNumberId,
        enabled: channelConfig?.whatsapp?.configured ? channelConfig.whatsapp.enabled : true,
      }))
      setWebsiteEnabled(Boolean(channelConfig?.websiteChat?.enabled))
      setWebsiteOrigin(channelConfig?.websiteChat?.origin || '')
    } catch {
      setChannels({ whatsapp: { configured: false }, websiteChat: { enabled: false } })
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

  async function saveAssistant(event) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setSaved(null)
    try {
      await aiApi.updateConfig({
        greeting: assistant.greeting,
        tone: assistant.tone,
        publicDescription: assistant.publicDescription,
      })
      setSaved('Public assistant wording saved. It cannot change security or payment rules.')
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save assistant settings')
    } finally {
      setBusy(false)
    }
  }

  async function saveWhatsapp(event) {
    event.preventDefault()
    setChannelBusy(true)
    setError(null)
    setSaved(null)
    try {
      await conversationsApi.saveWhatsapp(whatsapp)
      setSaved('WhatsApp Cloud API credentials saved. Inbound messages will appear under Conversations.')
      setWhatsapp((prev) => ({ ...prev, accessToken: '', appSecret: '' }))
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save WhatsApp settings')
    } finally {
      setChannelBusy(false)
    }
  }

  async function saveWebsite(event) {
    event.preventDefault()
    setChannelBusy(true)
    setError(null)
    setSaved(null)
    try {
      await conversationsApi.saveWebsite({ enabled: websiteEnabled, origin: websiteOrigin || null })
      setSaved(websiteEnabled ? 'Website chat is on. Use the slug and embed on the public site.' : 'Website chat is off.')
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save website chat')
    } finally {
      setChannelBusy(false)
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

      <div>
        <h2 className="text-lg font-bold text-white">Public assistant</h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Greeting and tone for website and WhatsApp chat. They cannot override booking, stock, or payment rules.
        </p>
      </div>
      <form className="space-y-5 bg-slate-900 border border-slate-800 rounded-2xl p-5" onSubmit={saveAssistant}>
        <FormField label="Greeting" hint="Used when a customer says hello. Leave blank for the default.">
          <Input
            value={assistant.greeting}
            onChange={(e) => setAssistant({ ...assistant, greeting: e.target.value })}
            maxLength={500}
            placeholder="Welcome to our salon. How can I help?"
          />
        </FormField>
        <FormField label="Tone">
          <Select value={assistant.tone} onChange={(e) => setAssistant({ ...assistant, tone: e.target.value })}>
            <option value="friendly">Friendly</option>
            <option value="professional">Professional</option>
            <option value="brief">Brief</option>
          </Select>
        </FormField>
        <FormField label="Public description" hint="Short facts the assistant may use. Never include other tenants or private prices that are not in tools.">
          <Textarea
            value={assistant.publicDescription}
            onChange={(e) => setAssistant({ ...assistant, publicDescription: e.target.value })}
            maxLength={2000}
            rows={4}
          />
        </FormField>
        <div className="flex justify-end">
          <Button type="submit" loading={busy}>Save assistant</Button>
        </div>
      </form>

      <div>
        <h2 className="text-lg font-bold text-white">Customer chat</h2>
        <p className="text-sm text-slate-500 mt-0.5">
          WhatsApp and website chat share one inbox. Scripted replies never confirm a booking or payment.
        </p>
      </div>

      <form className="space-y-5 bg-slate-900 border border-slate-800 rounded-2xl p-5" onSubmit={saveWebsite}>
        <label className="flex items-center gap-3 text-sm text-slate-200">
          <input
            type="checkbox"
            checked={websiteEnabled}
            onChange={(e) => setWebsiteEnabled(e.target.checked)}
          />
          Enable website chat
        </label>
        <FormField
          label="Public website origin"
          hint="The origin of your salon site, for example http://localhost:5174 or https://www.example.com. Required for browser chat from that site."
        >
          <Input
            value={websiteOrigin}
            onChange={(e) => setWebsiteOrigin(e.target.value)}
            placeholder="http://localhost:5174"
          />
        </FormField>
        {channels?.websiteChat?.slug && (
          <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-3 space-y-2 text-xs text-slate-400">
            <p>Tenant slug: <span className="text-slate-200">{channels.websiteChat.slug}</span></p>
            <p>Built-in test page: <span className="text-slate-200">{channels.websiteChat.publicUrl || channels.websiteChat.publicPath}</span></p>
            <p>Catalogue: <span className="text-slate-200">GET /api/v1/public/catalogue/{channels.websiteChat.slug}</span></p>
            <p className="text-slate-500">Embed on the public site (API must be reachable from the browser):</p>
            <pre className="whitespace-pre-wrap text-slate-300">{`<script src="${window.location.origin}/spa-chat-widget.js" data-slug="${channels.websiteChat.slug}" data-api="http://127.0.0.1:3000/api/v1" async></script>`}</pre>
          </div>
        )}
        <div className="flex justify-end">
          <Button type="submit" loading={channelBusy}>Save website chat</Button>
        </div>
      </form>

      <form className="space-y-5 bg-slate-900 border border-slate-800 rounded-2xl p-5" onSubmit={saveWhatsapp}>
        <p className="text-sm text-slate-400">
          {channels?.whatsapp?.configured ? 'WhatsApp is configured. Saving again replaces the access token.' : 'Paste Cloud API credentials from Meta. The webhook path is /api/v1/webhooks/whatsapp.'}
        </p>
        <label className="flex items-center gap-3 text-sm text-slate-200">
          <input
            type="checkbox"
            checked={whatsapp.enabled}
            onChange={(e) => setWhatsapp({ ...whatsapp, enabled: e.target.checked })}
          />
          Enable WhatsApp
        </label>
        <FormField label="Phone number ID" required>
          <Input value={whatsapp.phoneNumberId} onChange={(e) => setWhatsapp({ ...whatsapp, phoneNumberId: e.target.value })} required />
        </FormField>
        <FormField label="Access token" required hint="Stored encrypted. Leave blank only if you are not rotating the token.">
          <Input type="password" value={whatsapp.accessToken} onChange={(e) => setWhatsapp({ ...whatsapp, accessToken: e.target.value })} required />
        </FormField>
        <FormField label="App secret" hint="Used to verify inbound webhook signatures.">
          <Input type="password" value={whatsapp.appSecret} onChange={(e) => setWhatsapp({ ...whatsapp, appSecret: e.target.value })} />
        </FormField>
        <FormField label="WABA ID">
          <Input value={whatsapp.wabaId} onChange={(e) => setWhatsapp({ ...whatsapp, wabaId: e.target.value })} />
        </FormField>
        <FormField label="Display number">
          <Input value={whatsapp.displayNumber} onChange={(e) => setWhatsapp({ ...whatsapp, displayNumber: e.target.value })} placeholder="07xx" />
        </FormField>
        <div className="flex justify-end">
          <Button type="submit" loading={channelBusy}>Save WhatsApp</Button>
        </div>
      </form>
    </div>
  )
}
