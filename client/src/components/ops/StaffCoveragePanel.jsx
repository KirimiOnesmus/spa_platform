import { useCallback, useEffect, useMemo, useState } from 'react'
import Button from '../ui/Button'
import { FormField, Input, Select } from '../ui/FormField'
import { ErrorState } from '../ui/States'
import { ApiError, servicesApi, staffingApi } from '../../lib/api'
import { unwrapList } from '../../lib/owner'

const WEEKDAYS = [
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
  { value: 0, label: 'Sunday' },
]

export default function StaffCoveragePanel({ userId, branches = [] }) {
  const [catalogue, setCatalogue] = useState([])
  const [assignments, setAssignments] = useState([])
  const [schedules, setSchedules] = useState([])
  const [timeOff, setTimeOff] = useState([])
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [branchId, setBranchId] = useState('')
  const [shift, setShift] = useState({ weekday: 1, startTime: '09:00', endTime: '17:00' })
  const [leave, setLeave] = useState({ startsAt: '', endsAt: '', reason: '' })

  const branchOptions = useMemo(
    () => (branches || []).map((b) => ({
      branch_id: b.branch_id,
      name: b.branch_name || b.name,
    })),
    [branches],
  )

  const load = useCallback(async () => {
    setError(null)
    try {
      const [assigned, hours, leaveRows] = await Promise.all([
        staffingApi.listServices({ userId }),
        staffingApi.listSchedules({ userId }),
        staffingApi.listTimeOff({ userId }),
      ])
      setAssignments(Array.isArray(assigned) ? assigned : assigned?.data ?? [])
      setSchedules(Array.isArray(hours) ? hours : hours?.data ?? [])
      setTimeOff(Array.isArray(leaveRows) ? leaveRows : leaveRows?.data ?? [])
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load staff coverage')
    }
  }, [userId])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    setBranchId('')
  }, [userId])

  useEffect(() => {
    setBranchId((current) => current || branchOptions[0]?.branch_id || '')
  }, [branchOptions])

  useEffect(() => {
    if (!branchId) { setCatalogue([]); return undefined }
    servicesApi.listByBranch(branchId)
      .then((res) => setCatalogue(unwrapList(res)))
      .catch(() => setCatalogue([]))
    return undefined
  }, [branchId])

  const assignedIds = useMemo(
    () => new Set(assignments.filter((row) => row.branch_id === branchId && row.status === 'active').map((row) => row.service_id)),
    [assignments, branchId],
  )

  const branchHours = schedules.filter((row) => row.branch_id === branchId)

  async function toggleService(serviceId, checked) {
    setBusy(true)
    setError(null)
    try {
      if (checked) {
        await staffingApi.assignService({ userId, branchId, serviceId })
      } else {
        const row = assignments.find((item) => item.branch_id === branchId && item.service_id === serviceId)
        if (row) await staffingApi.removeService(row.staff_service_id)
      }
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update qualification')
    } finally {
      setBusy(false)
    }
  }

  async function addShift(event) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await staffingApi.createSchedule({
        userId,
        branchId,
        weekday: Number(shift.weekday),
        startTime: shift.startTime.length === 5 ? `${shift.startTime}:00` : shift.startTime,
        endTime: shift.endTime.length === 5 ? `${shift.endTime}:00` : shift.endTime,
      })
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save hours')
    } finally {
      setBusy(false)
    }
  }

  async function addLeave(event) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await staffingApi.createTimeOff({
        userId,
        branchId: branchId || undefined,
        startsAt: leave.startsAt,
        endsAt: leave.endsAt,
        reason: leave.reason || undefined,
      })
      setLeave({ startsAt: '', endsAt: '', reason: '' })
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save time off')
    } finally {
      setBusy(false)
    }
  }

  if (branchOptions.length === 0) {
    return (
      <section id="coverage" className="dashboard-card space-y-2 p-5">
        <h2 className="text-sm font-semibold text-white">Coverage</h2>
        <p className="text-sm text-slate-500">Assign this person to a branch first, then set services, weekly hours, and leave.</p>
      </section>
    )
  }

  return (
    <div id="coverage" className="space-y-4">
      {error && <ErrorState message={error} />}

      <FormField label="Branch">
        <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
          {branchOptions.map((b) => (
            <option key={b.branch_id} value={b.branch_id}>{b.name}</option>
          ))}
        </Select>
      </FormField>

      <section className="dashboard-card space-y-3 p-5">
        <h2 className="text-sm font-semibold text-white">Services they can perform here</h2>
        {catalogue.length === 0 ? (
          <p className="text-sm text-slate-500">No services in the catalogue yet.</p>
        ) : (
          <div className="space-y-2">
            {catalogue.map((service) => (
              <label key={service.service_id} className="flex items-center gap-2 text-sm text-slate-300">
                <input
                  type="checkbox"
                  disabled={busy || !branchId}
                  checked={assignedIds.has(service.service_id)}
                  onChange={(e) => toggleService(service.service_id, e.target.checked)}
                />
                {service.name}
              </label>
            ))}
          </div>
        )}
      </section>

      <section className="dashboard-card space-y-3 p-5">
        <h2 className="text-sm font-semibold text-white">Weekly hours</h2>
        <ul className="space-y-2 text-sm text-slate-300">
          {branchHours.map((row) => (
            <li key={row.schedule_id} className="flex items-center justify-between gap-3">
              <span>
                {WEEKDAYS.find((d) => d.value === Number(row.weekday))?.label} · {String(row.start_time).slice(0, 5)}–{String(row.end_time).slice(0, 5)}
              </span>
              <Button size="sm" variant="ghost" onClick={async () => { setBusy(true); await staffingApi.removeSchedule(row.schedule_id); await load(); setBusy(false) }}>Remove</Button>
            </li>
          ))}
          {branchHours.length === 0 && <li className="text-slate-500">No hours yet. Until hours are saved, existing bookings still treat this person as available all day.</li>}
        </ul>
        <form className="grid gap-3 sm:grid-cols-4" onSubmit={addShift}>
          <Select value={shift.weekday} onChange={(e) => setShift({ ...shift, weekday: e.target.value })}>
            {WEEKDAYS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
          </Select>
          <Input type="time" value={shift.startTime} onChange={(e) => setShift({ ...shift, startTime: e.target.value })} required />
          <Input type="time" value={shift.endTime} onChange={(e) => setShift({ ...shift, endTime: e.target.value })} required />
          <Button type="submit" loading={busy} disabled={!branchId}>Add hours</Button>
        </form>
      </section>

      <section className="dashboard-card space-y-3 p-5">
        <h2 className="text-sm font-semibold text-white">Time off</h2>
        <ul className="space-y-2 text-sm text-slate-300">
          {timeOff.map((row) => (
            <li key={row.time_off_id} className="flex items-center justify-between gap-3">
              <span>
                {new Date(row.starts_at).toLocaleString('en-KE')} – {new Date(row.ends_at).toLocaleString('en-KE')}
                {row.reason ? ` · ${row.reason}` : ''}
              </span>
              <Button size="sm" variant="ghost" onClick={async () => { setBusy(true); await staffingApi.cancelTimeOff(row.time_off_id); await load(); setBusy(false) }}>Cancel</Button>
            </li>
          ))}
          {timeOff.length === 0 && <li className="text-slate-500">No leave recorded.</li>}
        </ul>
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={addLeave}>
          <FormField label="Starts"><Input type="datetime-local" value={leave.startsAt} onChange={(e) => setLeave({ ...leave, startsAt: e.target.value })} required /></FormField>
          <FormField label="Ends"><Input type="datetime-local" value={leave.endsAt} onChange={(e) => setLeave({ ...leave, endsAt: e.target.value })} required /></FormField>
          <FormField label="Reason"><Input value={leave.reason} onChange={(e) => setLeave({ ...leave, reason: e.target.value })} /></FormField>
          <div className="flex items-end"><Button type="submit" loading={busy}>Add leave</Button></div>
        </form>
      </section>
    </div>
  )
}
