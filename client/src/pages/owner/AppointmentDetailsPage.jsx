import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { RiArrowLeftLine, RiDownloadLine } from 'react-icons/ri'
import Button from '../../components/ui/Button'
import StatusBadge from '../../components/ui/StatusBadge'
import Modal from '../../components/ui/Modal'
import { FormField, Select, Textarea } from '../../components/ui/FormField'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, appointmentsApi } from '../../lib/api'
import { dateIso, formatDate, formatTime, money, printHtml, publicBookingRef } from '../../lib/owner'
import { useSession } from '../../stores/session'
import { ROLES } from '../../lib/auth'

export default function AppointmentDetailsPage() {
  const { appointmentId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useSession()
  const [appt, setAppt] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [completeNote, setCompleteNote] = useState(null)
  const [staffOptions, setStaffOptions] = useState([])
  const [staffId, setStaffId] = useState('')
  const canAssign = user?.role !== ROLES.STAFF
  const backPath = location.pathname.startsWith('/staff') ? '/staff/schedule' : '/app/appointments'

  const load = useCallback(async () => {
    try {
      const row = await appointmentsApi.get(appointmentId)
      setAppt(row)
      setStaffId(row?.staff_id || '')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load appointment')
    }
  }, [appointmentId])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    if (!appt?.branch_id || !appt?.service_id || !canAssign) {
      setStaffOptions([])
      return undefined
    }
    let cancelled = false
    appointmentsApi.staffAvailability({
      branchId: appt.branch_id,
      serviceId: appt.service_id,
      date: dateIso(appt.scheduled_date),
      time: String(appt.scheduled_time || '').match(/\d{2}:\d{2}/)?.[0],
      bookingSource: appt.booking_source || 'online',
      excludeAppointmentId: appt.appointment_id,
    }).then((data) => {
      if (!cancelled) setStaffOptions(data?.staff ?? data?.data?.staff ?? [])
    }).catch(() => {
      if (!cancelled) setStaffOptions([])
    })
    return () => { cancelled = true }
  }, [appt?.appointment_id, appt?.branch_id, appt?.booking_source, appt?.scheduled_date, appt?.scheduled_time, appt?.service_id, canAssign])

  async function setStatus(status, notes) {
    setBusy(true)
    try {
      await appointmentsApi.updateStatus(appointmentId, status, undefined, notes)
      setCompleteNote(null)
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update status')
    } finally {
      setBusy(false)
    }
  }

  async function assignStaff(event) {
    event.preventDefault()
    if (!staffId) {
      setError('Select a staff member to assign')
      return
    }
    setBusy(true)
    try {
      await appointmentsApi.update(appointmentId, { staffId })
      setError(null)
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not assign staff')
    } finally {
      setBusy(false)
    }
  }

  function downloadPdf() {
    if (!appt) return
    const ref = publicBookingRef(appt.appointment_id)
    printHtml(`Appointment ${ref}`, `
      <h1>Appointment confirmation</h1>
      <p>${appt.customer_name} · ${appt.service_name}</p>
      <table>
        <tr><th>Reference</th><td>${ref}</td></tr>
        <tr><th>Date</th><td>${formatDate(appt.scheduled_date)} ${formatTime(appt.scheduled_time)}</td></tr>
        <tr><th>Duration</th><td>${appt.duration_minutes} minutes</td></tr>
        <tr><th>Staff</th><td>${appt.staff_name || 'Unassigned'}</td></tr>
        <tr><th>Branch</th><td>${appt.branch_name}</td></tr>
        <tr><th>Price</th><td>${money(appt.price)}</td></tr>
        <tr><th>Status</th><td>${appt.status}</td></tr>
        <tr><th>Notes</th><td>${appt.notes || '—'}</td></tr>
      </table>
    `)
  }

  if (!appt && !error) return <LoadingState label="Loading appointment…" />
  if (error && !appt) return <ErrorState message={error} />

  const assignable = staffOptions.filter((row) => row.isFree || row.userId === appt.staff_id)
  const staffChanged = staffId && staffId !== appt.staff_id

  return (
    <div className="max-w-full space-y-5">
      <Button variant="ghost" icon={RiArrowLeftLine} onClick={() => navigate(backPath)}>
        {location.pathname.startsWith('/staff') ? 'Back to schedule' : 'Back'}
      </Button>
      {error && <ErrorState message={error} />}
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs text-indigo-300">{publicBookingRef(appt.appointment_id)}</p>
          <h1 className="text-xl font-bold text-white mt-1">{appt.customer_name}</h1>
          <p className="text-sm text-slate-500 mt-0.5">{appt.service_name} · {appt.branch_name}</p>
        </div>
        <StatusBadge status={appt.status} />
      </div>
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 grid sm:grid-cols-2 gap-4 text-sm">
        <div><p className="text-xs text-slate-500">When</p><p className="text-slate-200">{formatDate(appt.scheduled_date)} {formatTime(appt.scheduled_time)}</p></div>
        <div>
          <p className="text-xs text-slate-500">Staff</p>
          <p className={appt.staff_name ? 'text-slate-200' : 'text-amber-400'}>{appt.staff_name || 'Unassigned'}</p>
        </div>
        <div><p className="text-xs text-slate-500">Price</p><p className="text-emerald-400">{money(appt.price)}</p></div>
        <div><p className="text-xs text-slate-500">Deposit</p><p className="text-slate-200">{appt.deposit_paid ? `Paid ${money(appt.deposit_amount || 0)}` : appt.deposit_amount ? `Due ${money(appt.deposit_amount)}` : '—'}</p></div>
        <div><p className="text-xs text-slate-500">Phone</p><p className="text-slate-200">{appt.customer_phone}</p></div>
        <div><p className="text-xs text-slate-500">Source</p><p className="text-slate-200">{String(appt.booking_source || '—').replace('_', ' ')}</p></div>
      </div>
      {canAssign && !['completed', 'cancelled'].includes(appt.status) && (
        <form className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3" onSubmit={assignStaff}>
          <div>
            <h2 className="text-sm font-semibold text-white">Assign staff</h2>
            <p className="text-xs text-slate-500 mt-0.5">Website bookings appear here so you can confirm who will take the chair.</p>
          </div>
          <FormField label="Staff" required>
            <Select value={staffId} onChange={(e) => setStaffId(e.target.value)}>
              <option value="">Select staff</option>
              {assignable.map((row) => (
                <option key={row.userId} value={row.userId}>
                  {row.name}{row.userId === appt.staff_id ? ' (current)' : row.isFree ? '' : ' (busy)'}
                </option>
              ))}
            </Select>
          </FormField>
          {assignable.length === 0 && (
            <p className="text-xs text-amber-400">No qualified staff is free for this slot. Check coverage for this service and date.</p>
          )}
          <Button type="submit" loading={busy} disabled={!staffChanged}>
            {appt.staff_id ? 'Update staff' : 'Assign staff'}
          </Button>
        </form>
      )}
      {appt.internal_notes && user?.role !== ROLES.STAFF && (
        <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-4 text-sm text-amber-200">
          Staff note: {appt.internal_notes}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {user?.role !== ROLES.STAFF && <Button variant="secondary" icon={RiDownloadLine} onClick={downloadPdf}>Download PDF</Button>}
        {user?.role !== ROLES.STAFF && appt.status === 'scheduled' && <Button loading={busy} onClick={() => setStatus('confirmed')}>Confirm</Button>}
        {user?.role !== ROLES.STAFF && ['scheduled', 'confirmed'].includes(appt.status) && <Button variant="danger" loading={busy} onClick={() => setStatus('cancelled')}>Cancel</Button>}
        {appt.status === 'confirmed' && <Button loading={busy} onClick={() => setStatus('in_progress')}>Start appointment</Button>}
        {appt.status === 'in_progress' && <Button loading={busy} onClick={() => setCompleteNote('')}>Complete appointment</Button>}
      </div>
      {completeNote !== null && (
        <Modal title="Complete appointment" eyebrow="Optional note" onClose={() => setCompleteNote(null)}>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); setStatus('completed', completeNote || undefined) }}>
            <FormField label="Note for the manager (optional)">
              <Textarea value={completeNote} onChange={(e) => setCompleteNote(e.target.value)} placeholder="Anything the manager should follow up on…" />
            </FormField>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setCompleteNote(null)}>Cancel</Button>
              <Button type="submit" loading={busy}>Complete</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
