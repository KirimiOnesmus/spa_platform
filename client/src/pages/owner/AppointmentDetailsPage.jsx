import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { RiArrowLeftLine, RiDownloadLine } from 'react-icons/ri'
import Button from '../../components/ui/Button'
import StatusBadge from '../../components/ui/StatusBadge'
import Modal from '../../components/ui/Modal'
import { FormField, Textarea } from '../../components/ui/FormField'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, appointmentsApi } from '../../lib/api'
import { formatDate, formatTime, money, printHtml } from '../../lib/owner'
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
  const backPath = location.pathname.startsWith('/staff') ? '/staff/schedule' : '/app/appointments'

  const load = useCallback(async () => {
    try {
      setAppt(await appointmentsApi.get(appointmentId))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load appointment')
    }
  }, [appointmentId])

  useEffect(() => { load() }, [load])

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

  function downloadPdf() {
    if (!appt) return
    printHtml(`Appointment ${appt.appointment_id}`, `
      <h1>Appointment confirmation</h1>
      <p>${appt.customer_name} · ${appt.service_name}</p>
      <table>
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

  return (
    <div className="max-w-3xl space-y-5">
      <Button variant="ghost" icon={RiArrowLeftLine} onClick={() => navigate(backPath)}>
        {location.pathname.startsWith('/staff') ? 'Back to schedule' : 'Back'}
      </Button>
      {error && <ErrorState message={error} />}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">{appt.customer_name}</h1>
          <p className="text-sm text-slate-500 mt-0.5">{appt.service_name} · {appt.branch_name}</p>
        </div>
        <StatusBadge status={appt.status} />
      </div>
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 grid sm:grid-cols-2 gap-4 text-sm">
        <div><p className="text-xs text-slate-500">When</p><p className="text-slate-200">{formatDate(appt.scheduled_date)} {formatTime(appt.scheduled_time)}</p></div>
        <div><p className="text-xs text-slate-500">Staff</p><p className="text-slate-200">{appt.staff_name || 'Unassigned'}</p></div>
        <div><p className="text-xs text-slate-500">Price</p><p className="text-emerald-400">{money(appt.price)}</p></div>
        <div><p className="text-xs text-slate-500">Phone</p><p className="text-slate-200">{appt.customer_phone}</p></div>
      </div>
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
