import { useCallback, useEffect, useState } from 'react'
import Button from '../../components/ui/Button'
import { FormField, Input } from '../../components/ui/FormField'
import CodeScanner from '../../components/ops/CodeScanner'
import { ApiError, deviceCall } from '../../lib/api'

const STORAGE_KEY = 'spa.scanner.device'

function readStored() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function writeStored(value) {
  try {
    if (value) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
    else window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Private mode may block persistence; pairing still works for this session.
  }
}

function parsePairing(raw) {
  const value = String(raw || '').trim()
  if (!value) return null
  try {
    const parsed = JSON.parse(value)
    if (parsed?.k && parsed?.s) return { deviceKey: parsed.k, deviceSecret: parsed.s }
  } catch {
    // Not JSON — treat as a badge token elsewhere.
  }
  return null
}

export default function ScannerKioskPage() {
  const [creds, setCreds] = useState(readStored)
  const [identity, setIdentity] = useState(null)
  const [key, setKey] = useState('')
  const [secret, setSecret] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)

  const heartbeat = useCallback(async (next = creds) => {
    if (!next?.deviceKey || !next?.deviceSecret) return
    const data = await deviceCall('/attendance/device/heartbeat', {
      method: 'POST',
      body: {},
      deviceKey: next.deviceKey,
      deviceSecret: next.deviceSecret,
    })
    setIdentity(data)
    setError(null)
    return data
  }, [creds])

  useEffect(() => {
    if (!creds) return undefined
    heartbeat(creds).catch((err) => {
      setError(err instanceof ApiError ? err.message : 'This device could not reach the API')
    })
    const timer = window.setInterval(() => {
      heartbeat(creds).catch(() => {})
    }, 30000)
    return () => window.clearInterval(timer)
  }, [creds, heartbeat])

  async function pairWith(next) {
    setBusy(true)
    setError(null)
    try {
      await heartbeat(next)
      writeStored(next)
      setCreds(next)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Pairing failed. Check the key and secret.')
    } finally {
      setBusy(false)
    }
  }

  function onPairingCode(raw) {
    const parsed = parsePairing(raw)
    if (parsed) pairWith(parsed)
  }

  async function submitPair(event) {
    event.preventDefault()
    await pairWith({ deviceKey: key.trim(), deviceSecret: secret.trim() })
  }

  async function onBadge(raw) {
    if (!creds) return
    const pairing = parsePairing(raw)
    if (pairing) return
    setBusy(true)
    setError(null)
    try {
      const data = await deviceCall('/attendance/scan', {
        method: 'POST',
        body: { token: String(raw).trim() },
        deviceKey: creds.deviceKey,
        deviceSecret: creds.deviceSecret,
      })
      setResult(data)
    } catch (err) {
      setResult(null)
      setError(err instanceof ApiError ? err.message : 'Scan rejected')
    } finally {
      setBusy(false)
    }
  }

  function unpair() {
    writeStored(null)
    setCreds(null)
    setIdentity(null)
    setResult(null)
  }

  const actionLabel = {
    clock_in: 'Clocked in',
    clock_out: 'Clocked out',
    ignored: 'Already recorded',
  }

  if (!creds) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-8">
        <div className="w-full max-w-lg space-y-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-indigo-400">Scanner kiosk</p>
            <h1 className="mt-1 text-2xl font-bold text-white">Pair this device</h1>
            <p className="mt-1 text-sm text-slate-500">
              Scan the pairing code from the owner setup page, or enter the device key and secret.
            </p>
          </div>
          {error && <p className="rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-sm text-red-400">{error}</p>}
          <CodeScanner
            onCode={onPairingCode}
            scanLabel="Scan the pairing code from the setup page"
            placeholder="Pairing payload"
            formats={['qr_code']}
            autoStart
            hideManual
          />
          <form className="dashboard-card space-y-3 p-5" onSubmit={submitPair}>
            <FormField label="Device key" required>
              <Input value={key} onChange={(e) => setKey(e.target.value)} className="font-mono text-xs" autoComplete="off" />
            </FormField>
            <FormField label="Device secret" required>
              <Input value={secret} onChange={(e) => setSecret(e.target.value)} className="font-mono text-xs" autoComplete="off" />
            </FormField>
            <Button type="submit" loading={busy} disabled={!key.trim() || !secret.trim()} className="w-full">
              Pair scanner
            </Button>
          </form>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 px-4 py-6">
      <header className="mx-auto flex w-full max-w-lg items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-indigo-400">Designated scanner</p>
          <h1 className="mt-1 text-xl font-bold text-white">{identity?.name || 'Attendance scanner'}</h1>
          <p className="text-sm text-slate-500">{identity?.branchName || 'Waiting for handshake…'}</p>
        </div>
        <Button type="button" size="sm" variant="ghost" onClick={unpair}>Unpair</Button>
      </header>

      <main className="mx-auto mt-6 w-full max-w-lg space-y-4">
        {error && <p className="rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-sm text-red-400">{error}</p>}
        {result && (
          <article className="dashboard-card p-5 text-center">
            <p className="text-xs uppercase tracking-widest text-indigo-400">{actionLabel[result.action] || result.action}</p>
            <p className="mt-2 text-2xl font-bold text-white">{result.staffName || 'Staff'}</p>
          </article>
        )}
        <CodeScanner
          onCode={onBadge}
          disabled={busy}
          autoStart
          formats={['qr_code']}
          scanLabel="Scan a staff ID card to clock in or out"
          placeholder="Badge token"
        />
        <p className="text-center text-xs text-slate-600">
          One badge is recorded per scan. Hold still after a successful read.
        </p>
      </main>
    </div>
  )
}
