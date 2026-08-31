import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { RiArrowLeftLine, RiCheckboxCircleLine } from 'react-icons/ri'
import Button from '../../components/ui/Button'
import { FormField, Input, Select } from '../../components/ui/FormField'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, branchesApi, devicesApi } from '../../lib/api'
import { unwrapList } from '../../lib/owner'
import { useSession } from '../../stores/session'
import { ROLES } from '../../lib/auth'

const STEPS = [
  { id: 'branch', label: 'Branch' },
  { id: 'identity', label: 'Identity' },
  { id: 'credentials', label: 'Credentials' },
  { id: 'handshake', label: 'Handshake' },
  { id: 'ready', label: 'Ready' },
]

function CopyField({ label, value }) {
  const [copied, setCopied] = useState(false)
  return (
    <FormField label={label}>
      <div className="flex gap-2">
        <Input readOnly value={value} className="font-mono text-xs" />
        <Button
          type="button"
          variant="secondary"
          onClick={async () => {
            await navigator.clipboard.writeText(value)
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
    </FormField>
  )
}

function Stepper({ current }) {
  const index = STEPS.findIndex((s) => s.id === current)
  return (
    <ol className="flex flex-wrap gap-2">
      {STEPS.map((step, i) => {
        const done = i < index
        const active = i === index
        return (
          <li
            key={step.id}
            className={`rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-wider ${
              active ? 'bg-indigo-600 text-[#fff]' : done ? 'bg-indigo-500/15 text-indigo-400' : 'bg-slate-800 text-slate-500'
            }`}
          >
            {i + 1}. {step.label}
          </li>
        )
      })}
    </ol>
  )
}

export default function DeviceConfigurePage() {
  const { tenantId } = useParams()
  const { user } = useSession()
  const navigate = useNavigate()
  const tenantQuery = tenantId ? { tenantId } : {}
  const listPath = tenantId ? `/platform/tenants/${tenantId}/scanners` : '/app/devices'
  const kioskUrl = `${window.location.origin}/device`

  const [step, setStep] = useState('branch')
  const [branches, setBranches] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [branchId, setBranchId] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [issued, setIssued] = useState(null)
  const [paired, setPaired] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await branchesApi.list({ limit: 100, ...tenantQuery })
      const rows = unwrapList(res)
      setBranches(rows)
      setBranchId((current) => current || rows[0]?.branch_id || '')
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load branches')
    } finally {
      setLoading(false)
    }
  }, [tenantId])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    if (step !== 'handshake' || !issued?.deviceId) return undefined
    let cancelled = false
    async function poll() {
      try {
        const device = await devicesApi.get(issued.deviceId, tenantQuery)
        if (!cancelled && device?.last_seen_at) {
          setPaired(true)
          setStep('ready')
        }
      } catch {
        // Keep waiting; the kiosk may not have connected yet.
      }
    }
    poll()
    const timer = window.setInterval(poll, 3000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [step, issued?.deviceId, tenantId])

  const branchName = branches.find((b) => b.branch_id === branchId)?.name || '—'

  async function issueCredentials(event) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const data = await devicesApi.provision({ name: name.trim(), branchId }, tenantQuery)
      setIssued(data)
      setStep('credentials')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not provision scanner')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <LoadingState label="Loading scanner setup…" />

  return (
    <div className="mx-auto w-full max-w-full space-y-5">
      <div className="flex items-start gap-3">
        {/* <button
          type="button"
          aria-label="Back to scanners"
          onClick={() => navigate(listPath)}
          className="rounded-xl p-2 text-slate-500 hover:bg-slate-800 hover:text-slate-200"
        >
          <RiArrowLeftLine />
        </button> */}
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-indigo-400">Scanner setup</p>
          <h1 className="text-xl font-bold text-white">Configure a scanning device</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Bind a reader to one branch, load its credentials on the kiosk, then wait for the handshake.
          </p>
        </div>
      </div>

      <Stepper current={step} />
      {error && <ErrorState message={error} />}

      {step === 'branch' && (
        branches.length === 0 ? (
          <EmptyState
            title="Create a branch first."
            body="A scanner is bound to one branch and will only accept ID cards issued for that branch."
          />
        ) : (
          <form
            className="dashboard-card space-y-4 p-5"
            onSubmit={(e) => { e.preventDefault(); if (branchId) setStep('identity') }}
          >
            <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-400">
              <li>Bind the reader to one branch.</li>
              <li>Name it, then issue a key and secret (shown once).</li>
              <li>Open the kiosk on the tablet and scan the pairing code.</li>
              <li>Wait here until the handshake records last-seen.</li>
            </ol>
            <FormField label="Branch" hint="This scanner will only accept ID cards issued for this branch." required>
              <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} required>
                {branches.map((b) => <option key={b.branch_id} value={b.branch_id}>{b.name}</option>)}
              </Select>
            </FormField>
            <div className="flex justify-end">
              <Button type="submit" disabled={!branchId}>Continue</Button>
            </div>
          </form>
        )
      )}

      {step === 'identity' && (
        <form className="dashboard-card space-y-4 p-5" onSubmit={issueCredentials}>
          <p className="text-sm text-slate-400">Branch: <span className="text-slate-200">{branchName}</span></p>
          <FormField label="Scanner name" hint="Use a place the team will recognise, such as Front desk or Staff entrance." required>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Front desk reader" required />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setStep('branch')}>Back</Button>
            <Button type="submit" loading={busy} disabled={!name.trim()}>Issue credentials</Button>
          </div>
        </form>
      )}

      {step === 'credentials' && issued && (
        <div className="dashboard-card space-y-4 p-5">
          <p className="text-sm text-amber-400">Shown once. The secret cannot be recovered later.</p>
          <CopyField label="Device key" value={issued.deviceKey} />
          <CopyField label="Device secret" value={issued.deviceSecret} />
          <CopyField label="Open on the scanner tablet" value={kioskUrl} />
          {issued.pairing && (
            <CopyField label="Pairing payload" value={JSON.stringify(issued.pairing)} />
          )}
          <p className="text-sm text-slate-500">
            Open the kiosk on the designated tablet, then scan the pairing code or paste the key and secret. The secret cannot be shown again after you leave this step.
          </p>
          {issued.pairingQr && (
            <div className="flex flex-col items-center gap-2">
              <img src={issued.pairingQr} alt="Scanner pairing code" className="h-48 w-48 rounded-xl bg-white p-2" />
              <p className="text-xs text-slate-500">Pairing code for the kiosk camera</p>
            </div>
          )}
          <div className="flex justify-end">
            <Button type="button" onClick={() => setStep('handshake')}>Credentials saved on device</Button>
          </div>
        </div>
      )}

      {step === 'handshake' && (
        <div className="dashboard-card space-y-4 p-5 text-center">
          <p className="text-sm font-semibold text-white">Waiting for the scanner to check in</p>
          <p className="text-sm text-slate-500">
            Keep this page open. When the kiosk at {branchName} completes pairing, last-seen will update and setup will finish.
          </p>
          <p className="text-xs text-slate-600">Polling every 3 seconds.</p>
          <Button type="button" variant="ghost" onClick={() => setStep('ready')}>Skip for now</Button>
        </div>
      )}

      {step === 'ready' && (
        <div className="dashboard-card space-y-4 p-5">
          <div className="flex items-center gap-2 text-indigo-400">
            <RiCheckboxCircleLine className="text-xl" />
            <h2 className="text-lg font-semibold text-white">{paired ? 'Scanner is live' : 'Scanner issued'}</h2>
          </div>
          <p className="text-sm text-slate-400">
            Staff clock in and out by scanning their ID card on this device. Do not use in-app clock buttons for arrival and departure.
          </p>
          {user?.role === ROLES.SYSTEM_ADMIN ? null : (
            <p className="text-sm text-slate-500">Tea and lunch breaks remain in the staff app so the floor view stays accurate.</p>
          )}
          <div className="flex justify-end">
            <Button type="button" onClick={() => navigate(listPath)}>Done</Button>
          </div>
        </div>
      )}
    </div>
  )
}
