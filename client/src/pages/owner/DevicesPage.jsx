import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { RiAddLine, RiArrowLeftLine, RiQrScanLine, RiRefreshLine } from 'react-icons/ri'
import { TableShell, Table } from '../../components/ui/DataTable'
import Button from '../../components/ui/Button'
import StatusBadge from '../../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, devicesApi } from '../../lib/api'
import { useSession } from '../../stores/session'
import { ROLES } from '../../lib/auth'

export default function DevicesPage() {
  const { tenantId } = useParams()
  const { user } = useSession()
  const navigate = useNavigate()
  const tenantQuery = tenantId ? { tenantId } : {}
  const isPlatform = user?.role === ROLES.SYSTEM_ADMIN
  const configurePath = tenantId ? `/platform/tenants/${tenantId}/scanners/new` : '/app/devices/new'
  const [devices, setDevices] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')

  const load = useCallback(async () => {
    setError(null)
    try {
      const devRes = await devicesApi.list({ limit: 50, ...tenantQuery })
      setDevices(devRes.data ?? devRes)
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
    { key: 'name', label: 'Scanner', priority: 'primary', mobileSlot: 'title' },
    { key: 'status', label: 'Status', priority: 'primary', mobileSlot: 'status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'last_seen_at',
      label: 'Last seen',
      priority: 'secondary',
      mobileSlot: 'meta',
      render: (r) => r.last_seen_at ? new Date(r.last_seen_at).toLocaleString('en-KE') : 'Never',
    },
    { key: 'branch_name', label: 'Branch', priority: 'secondary', mobileSlot: 'expand' },
    { key: 'device_key', label: 'Device key', priority: 'supporting', mobileSlot: 'expand', render: (r) => <span className="font-mono text-xs">{r.device_key}</span> },
    {
      key: 'pair',
      label: 'Setup',
      priority: 'supporting',
      mobileSlot: 'expand',
      render: (r) => r.last_seen_at
        ? <span className="text-xs text-indigo-400">Paired</span>
        : <span className="text-xs text-slate-500">Awaiting handshake</span>,
    },
    {
      key: 'actions',
      label: '',
      priority: 'primary',
      mobileSlot: 'actions',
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
              Configure a designated reader per branch. Staff clock in and out by scanning their ID card on that device.
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" icon={RiRefreshLine} onClick={load}>Refresh</Button>
          <Button icon={RiAddLine} onClick={() => navigate(configurePath)}>Configure scanner</Button>
        </div>
      </div>

      {error && <ErrorState message={error} />}

      <TableShell search={search} onSearch={setSearch}>
        {rows.length === 0 ? (
          <EmptyState
            icon={RiQrScanLine}
            title="No scanners yet."
            body="Run configuration, load credentials on the kiosk at /device, then wait for the handshake."
          />
        ) : (
          <Table cols={cols} rows={rows} />
        )}
      </TableShell>
    </div>
  )
}
