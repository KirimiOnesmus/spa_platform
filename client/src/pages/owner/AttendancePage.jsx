import { useCallback, useEffect, useState } from 'react'
import { RiRefreshLine, RiTimeLine } from 'react-icons/ri'
import { TableShell, Table } from '../../components/ui/DataTable'
import Button from '../../components/ui/Button'
import StatusBadge from '../../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { FormField, Input, Textarea } from '../../components/ui/FormField'
import { ApiError, attendanceApi } from '../../lib/api'

function fmtWhen(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' })
}

function toLocalInput(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export default function AttendancePage() {
  const [shifts, setShifts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState(null)
  const [editReason, setEditReason] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    try {
      const res = await attendanceApi.listShifts({ limit: 50 })
      setShifts(res.data ?? res)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load attendance')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const q = search.trim().toLowerCase()
  const rows = (Array.isArray(shifts) ? shifts : [])
    .filter((s) => !q || String(s.staff_name || '').toLowerCase().includes(q) || String(s.branch_name || '').toLowerCase().includes(q))
    .map((s) => ({ ...s, id: s.shift_id }))

  async function saveEdit() {
    if (!editing) return
    setSaving(true)
    setError(null)
    try {
      await attendanceApi.editShift(editing.shift_id, {
        clockInAt: new Date(editing.clock_in_at).toISOString(),
        clockOutAt: editing.clock_out_at ? new Date(editing.clock_out_at).toISOString() : undefined,
        editReason,
      })
      setEditing(null)
      setEditReason('')
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save shift')
    } finally {
      setSaving(false)
    }
  }

  const cols = [
    { key: 'staff_name', label: 'Staff', priority: 'primary', mobileSlot: 'title' },
    { key: 'status', label: 'Status', priority: 'primary', mobileSlot: 'status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'clock_in_at', label: 'Clock in', priority: 'secondary', mobileSlot: 'meta', render: (r) => fmtWhen(r.clock_in_at) },
    { key: 'branch_name', label: 'Branch', priority: 'secondary', mobileSlot: 'expand' },
    { key: 'clock_out_at', label: 'Clock out', priority: 'supporting', mobileSlot: 'expand', render: (r) => fmtWhen(r.clock_out_at) },
    {
      key: 'duration_minutes',
      label: 'Duration',
      priority: 'supporting',
      mobileSlot: 'expand',
      render: (r) => (r.duration_minutes == null ? '—' : `${r.duration_minutes} min`),
    },
    {
      key: 'actions',
      label: '',
      priority: 'primary',
      mobileSlot: 'actions',
      render: (r) => (
        <Button size="sm" variant="ghost" onClick={() => { setEditing({ ...r }); setEditReason(r.edit_reason || '') }}>
          Edit
        </Button>
      ),
    },
  ]

  if (loading) return <LoadingState label="Loading attendance…" />

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Attendance</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Shifts created when staff scan their ID card at a branch scanner.
          </p>
        </div>
        <Button variant="secondary" icon={RiRefreshLine} onClick={load}>Refresh</Button>
      </div>

      {error && <ErrorState message={error} />}

      <TableShell search={search} onSearch={setSearch}>
        {rows.length === 0 ? (
          <EmptyState icon={RiTimeLine} title="No shifts yet." body="Issue an ID card and scan it at a provisioned scanner to clock in." />
        ) : (
          <Table cols={cols} rows={rows} />
        )}
      </TableShell>

      {editing && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-700 rounded-2xl">
            <div className="px-6 py-5 border-b border-slate-800">
              <p className="text-xs uppercase tracking-widest text-indigo-400">Correct a shift</p>
              <h2 className="text-lg font-bold text-white mt-1">{editing.staff_name}</h2>
            </div>
            <div className="px-6 py-5 space-y-4">
              <FormField label="Clock in">
                <Input
                  type="datetime-local"
                  value={toLocalInput(editing.clock_in_at)}
                  onChange={(e) => setEditing({ ...editing, clock_in_at: e.target.value })}
                />
              </FormField>
              <FormField label="Clock out">
                <Input
                  type="datetime-local"
                  value={toLocalInput(editing.clock_out_at)}
                  onChange={(e) => setEditing({ ...editing, clock_out_at: e.target.value || null })}
                />
              </FormField>
              <FormField label="Reason" required hint="Required — corrections are written to the audit log.">
                <Textarea value={editReason} onChange={(e) => setEditReason(e.target.value)} />
              </FormField>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
                <Button loading={saving} disabled={editReason.trim().length < 3} onClick={saveEdit}>Save</Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
