import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { RiAddLine, RiArrowLeftLine, RiQrScanLine, RiRefreshLine } from 'react-icons/ri'
import { TableShell, Table } from '../../components/ui/DataTable'
import Button from '../../components/ui/Button'
import StatusBadge from '../../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { FormField, Input, Select } from '../../components/ui/FormField'
import { ApiError, branchesApi, devicesApi } from '../../lib/api'
import { useSession } from '../../stores/session'
import { ROLES } from '../../lib/auth'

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

export default function DevicesPage() {
  const { tenantId } = useParams()
  const { user } = useSession()
  const navigate = useNavigate()
  const tenantQuery = tenantId ? { tenantId } : {}
  const isPlatform = user?.role === ROLES.SYSTEM_ADMIN
  const [devices, setDevices] = useState([])
  const [branches, setBranches] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [branchId, setBranchId] = useState('')
  const [saving, setSaving] = useState(false)
  const [secretNotice, setSecretNotice] = useState(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const [devRes, branchRes] = await Promise.all([
        devicesApi.list({ limit: 50, ...tenantQuery }),
        branchesApi.list({ limit: 100, ...tenantQuery }),
      ])
      setDevices(devRes.data ?? devRes)
      const branchRows = branchRes.data ?? branchRes
      setBranches(branchRows)
      setBranchId((current) => current || branchRows[0]?.branch_id || '')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load scanners')
    } finally {
      setLoading(false)
    }
  }, [tenantId])

  useEffect(() => { load() }, [load])

  const q = search.trim().toLowerCase()
  const rows = (Array.isArray(devices) ? devices : [])
    .filter((d) => !q || [d.name, d.branch_name, d.device_key].some((v) => String(v || '').toLowerCase().includes(q)))
    .map((d) => ({ ...d, id: d.device_id }))

  async function provision() {
    setSaving(true)
    setError(null)
    try {
      const data = await devicesApi.provision({ name: name.trim(), branchId }, tenantQuery)
      setSecretNotice(data)
      setCreating(false)
      setName('')
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not provision scanner')
    } finally {
      setSaving(false)
    }
  }

  async function revoke(device) {
    if (!window.confirm(`Revoke ${device.name}? It will stop accepting scans immediately.`)) return
    setError(null)
    try {
      await devicesApi.revoke(device.device_id, tenantQuery)
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not revoke scanner')
    }
  }

  const cols = [
    { key: 'name', label: 'Scanner' },
    { key: 'branch_name', label: 'Branch' },
    { key: 'device_key', label: 'Device key', render: (r) => <span className="font-mono text-xs">{r.device_key}</span> },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'last_seen_at',
      label: 'Last seen',
      render: (r) => r.last_seen_at ? new Date(r.last_seen_at).toLocaleString('en-KE') : 'Never',
    },
    {
      key: 'actions',
      label: '',
      render: (r) => r.status === 'active' ? (
        <Button size="sm" variant="danger" onClick={() => revoke(r)}>Revoke</Button>
      ) : null,
    },
  ]

  if (loading) return <LoadingState label="Loading scanners…" />

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-start gap-3">
          {isPlatform && (
            <button
              type="button"
              aria-label="Back to tenant"
              onClick={() => navigate(`/platform/tenants/${tenantId}`)}
              className="rounded-xl p-2 text-slate-500 hover:bg-slate-800 hover:text-slate-200"
            >
              <RiArrowLeftLine />
            </button>
          )}
          <div>
            <h1 className="text-xl font-bold text-white">Scanners</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Each scanner is bound to one branch. Staff ID cards from another branch are rejected.
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" icon={RiRefreshLine} onClick={load}>Refresh</Button>
          <Button icon={RiAddLine} onClick={() => setCreating(true)}>Provision scanner</Button>
        </div>
      </div>

      {error && <ErrorState message={error} />}

      <TableShell search={search} onSearch={setSearch}>
        {rows.length === 0 ? (
          <EmptyState icon={RiQrScanLine} title="No scanners yet." body="Provision a device for a branch, then load its key and secret onto the reader." />
        ) : (
          <Table cols={cols} rows={rows} />
        )}
      </TableShell>

      {creating && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-700 rounded-2xl">
            <div className="px-6 py-5 border-b border-slate-800">
              <p className="text-xs uppercase tracking-widest text-indigo-400">Attendance</p>
              <h2 className="text-lg font-bold text-white mt-1">Provision scanner</h2>
            </div>
            <div className="px-6 py-5 space-y-4">
              <FormField label="Name" required>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Front desk reader" />
              </FormField>
              <FormField label="Branch" required>
                <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                  {branches.map((b) => (
                    <option key={b.branch_id} value={b.branch_id}>{b.name}</option>
                  ))}
                </Select>
              </FormField>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setCreating(false)}>Cancel</Button>
                <Button loading={saving} disabled={!name.trim() || !branchId} onClick={provision}>Provision</Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {secretNotice && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-700 rounded-2xl">
            <div className="px-6 py-5 border-b border-slate-800">
              <p className="text-xs uppercase tracking-widest text-amber-400">Shown once</p>
              <h2 className="text-lg font-bold text-white mt-1">Save these credentials</h2>
            </div>
            <div className="px-6 py-5 space-y-4">
              <p className="text-sm text-slate-400">
                The device secret is not stored in recoverable form. Copy both values onto the scanner now.
              </p>
              <CopyField label="Device key" value={secretNotice.deviceKey} />
              <CopyField label="Device secret" value={secretNotice.deviceSecret} />
              <div className="flex justify-end">
                <Button onClick={() => setSecretNotice(null)}>I have saved these</Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
