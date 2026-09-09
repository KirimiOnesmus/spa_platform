import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { RiArrowLeftLine, RiIdCardLine, RiPrinterLine } from 'react-icons/ri'
import Button from '../../components/ui/Button'
import StatusBadge from '../../components/ui/StatusBadge'
import StaffIdPreview from '../../components/ops/StaffIdPreview'
import StaffCoveragePanel from '../../components/ops/StaffCoveragePanel'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { FormField, Input, Select } from '../../components/ui/FormField'
import Modal from '../../components/ui/Modal'
import { Table, TableShell } from '../../components/ui/DataTable'
import {
  ApiError,
  appointmentsApi,
  attendanceApi,
  bookingHoldsApi,
  branchesApi,
  reportsApi,
  staffIdApi,
  tenantsApi,
  usersApi,
} from '../../lib/api'
import { formatDate, formatTime, initials, money, readPhotoFile, unwrapList } from '../../lib/owner'
import { printStaffIdCard } from '../../lib/staffIdPrint'
import { useSession } from '../../stores/session'
import { ROLES } from '../../lib/auth'

const ROLE_LABEL = {
  owner: 'Owner',
  manager: 'Manager',
  dispatch_officer: 'Dispatch officer',
  staff: 'General staff',
}

function dutyOf(staff) {
  return staff?.jobTitle || ROLE_LABEL[staff?.role] || staff?.role || 'Staff'
}

function fmtWhen(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' })
}

export default function StaffDetailsPage() {
  const { userId } = useParams()
  const navigate = useNavigate()
  const { user: sessionUser } = useSession()
  const [staff, setStaff] = useState(null)
  const [cards, setCards] = useState([])
  const [branches, setBranches] = useState([])
  const [branding, setBranding] = useState(null)
  const [appointments, setAppointments] = useState([])
  const [shifts, setShifts] = useState([])
  const [holds, setHolds] = useState([])
  const [stats, setStats] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)
  const [form, setForm] = useState(null)
  const [issueFor, setIssueFor] = useState(false)
  const [branchId, setBranchId] = useState('')
  const [issued, setIssued] = useState(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const [user, cardRes, branchesRes, tenant, apptsRes, shiftsRes, holdsRes, performance] = await Promise.all([
        usersApi.get(userId),
        staffIdApi.getCard(userId).catch(() => []),
        branchesApi.list({ limit: 100 }),
        tenantsApi.me().catch(() => null),
        appointmentsApi.list({ staffId: userId, limit: 20 }).catch(() => ({ data: [] })),
        attendanceApi.listShifts({ userId, limit: 20 }).catch(() => ({ data: [] })),
        bookingHoldsApi.list({ staffId: userId }).catch(() => []),
        reportsApi.getStaffPerformance({}).catch(() => []),
      ])
      setStaff(user)
      setCards(Array.isArray(cardRes) ? cardRes : unwrapList(cardRes))
      setBranches(unwrapList(branchesRes))
      setBranding(tenant)
      setAppointments(unwrapList(apptsRes))
      setShifts(unwrapList(shiftsRes))
      setHolds(Array.isArray(holdsRes) ? holdsRes : unwrapList(holdsRes))
      const perfList = Array.isArray(performance) ? performance : unwrapList(performance)
      setStats(perfList.find((row) => row.user_id === userId) || null)
      setBranchId((current) => current || user?.branches?.[0]?.branch_id || '')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load staff')
    } finally {
      setLoading(false)
    }
  }, [userId])

  useEffect(() => {
    setStaff(null)
    setLoading(true)
  }, [userId])

  useEffect(() => { load() }, [load])

  const activeCard = cards.find((c) => c.status === 'active') || cards[0]
  const photo = staff?.photoUrl || activeCard?.photoUrl
  const branchNames = (staff?.branches || []).map((b) => b.branch_name || b.name).filter(Boolean)

  function openEdit() {
    setForm({
      name: staff.name,
      email: staff.email,
      phone: staff.phone || '',
      role: staff.role,
      jobTitle: staff.jobTitle || '',
      photoUrl: staff.photoUrl || '',
      branchIds: (staff.branches || []).map((b) => b.branch_id),
      currentBranchIds: (staff.branches || []).map((b) => b.branch_id),
    })
  }

  async function saveStaff(event) {
    event.preventDefault()
    setBusyId('form')
    setError(null)
    try {
      await usersApi.update(userId, {
        name: form.name,
        phone: form.phone || undefined,
        jobTitle: form.jobTitle || undefined,
        photoUrl: form.photoUrl || undefined,
        role: form.role,
      })
      for (const id of form.branchIds.filter((id) => !form.currentBranchIds.includes(id))) {
        await usersApi.assignBranch(userId, id)
      }
      for (const id of form.currentBranchIds.filter((id) => !form.branchIds.includes(id))) {
        await usersApi.removeBranch(userId, id)
      }
      setForm(null)
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save staff')
    } finally {
      setBusyId(null)
    }
  }

  async function issueCard(selectedBranchId) {
    setBusyId('card')
    setError(null)
    try {
      const data = await staffIdApi.issue(userId, selectedBranchId ? { branchId: selectedBranchId } : {})
      setIssued({ ...data, staffName: data.staffName || staff.name })
      setIssueFor(false)
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not issue ID card')
    } finally {
      setBusyId(null)
    }
  }

  async function regenerateQr() {
    setBusyId('card')
    setError(null)
    try {
      const data = await staffIdApi.regenerate(userId)
      setIssued({
        ...data,
        staffName: staff.name,
        photoUrl: staff.photoUrl,
        jobTitle: staff.jobTitle,
        joinedAt: staff.createdAt,
      })
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not regenerate QR')
    } finally {
      setBusyId(null)
    }
  }

  function printIssued(data) {
    printStaffIdCard({
      name: data.staffName || data.name || staff.name,
      jobTitle: data.jobTitle || data.job_title || dutyOf(staff),
      cardNumber: data.cardNumber || data.card_number,
      branchName: data.branchName || data.branch_name || branchNames[0],
      tenantName: data.tenantName || branding?.name,
      joinedAt: data.joinedAt || staff.createdAt,
      photoUrl: data.photoUrl || staff.photoUrl,
      qrCode: data.qrCode,
      primaryColor: data.primaryColor || branding?.primary_color,
      secondaryColor: data.secondaryColor || branding?.secondary_color,
      logoPath: data.logoPath || branding?.logo_path,
    })
  }

  async function deactivate() {
    if (!window.confirm(`Deactivate ${staff.name}? They will no longer be able to sign in.`)) return
    setBusyId('status')
    setError(null)
    try {
      await usersApi.deactivate(userId)
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not deactivate staff')
    } finally {
      setBusyId(null)
    }
  }

  if (staff && staff.userId !== userId) return <LoadingState label="Loading staff…" />
  if (loading) return <LoadingState label="Loading staff…" />
  if (error && !staff) return <ErrorState message={error} />

  const appointmentCols = [
    { key: 'customer', label: 'Customer', priority: 'primary', mobileSlot: 'title', render: (r) => r.customer_name },
    { key: 'price', label: 'Price', priority: 'primary', mobileSlot: 'value', align: 'right', render: (r) => <span className="text-emerald-400">{money(r.price)}</span> },
    { key: 'status', label: 'Status', priority: 'primary', mobileSlot: 'status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'when', label: 'When', priority: 'secondary', mobileSlot: 'meta', render: (r) => `${formatDate(r.scheduled_date)} ${formatTime(r.scheduled_time)}` },
    { key: 'service', label: 'Service', priority: 'secondary', mobileSlot: 'expand', render: (r) => r.service_name },
    { key: 'branch', label: 'Branch', priority: 'supporting', mobileSlot: 'expand', render: (r) => r.branch_name },
  ]

  const shiftCols = [
    { key: 'branch_name', label: 'Branch', priority: 'primary', mobileSlot: 'title' },
    { key: 'status', label: 'Status', priority: 'primary', mobileSlot: 'status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'clock_in_at', label: 'Clock in', priority: 'secondary', mobileSlot: 'meta', render: (r) => fmtWhen(r.clock_in_at) },
    { key: 'clock_out_at', label: 'Clock out', priority: 'supporting', mobileSlot: 'expand', render: (r) => fmtWhen(r.clock_out_at) },
    { key: 'duration_minutes', label: 'Duration', priority: 'supporting', mobileSlot: 'expand', render: (r) => (r.duration_minutes == null ? '—' : `${r.duration_minutes} min`) },
  ]

  return (
    <div className="mx-auto w-full max-w-full space-y-5">
     
      {error && <ErrorState message={error} />}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          {photo ? (
            <img src={photo} alt="" className="h-16 w-16 rounded-full object-cover border border-slate-700" />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-indigo-500/15 text-lg font-bold text-indigo-300">
              {initials(staff.name)}
            </div>
          )}
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-indigo-400">Staff record</p>
            <h1 className="text-xl font-bold text-white">{staff.name}</h1>
            <p className="mt-0.5 text-sm text-slate-500">
              {dutyOf(staff)} · {ROLE_LABEL[staff.role] || staff.role}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={staff.status} />
          <Button size="sm" variant="ghost" onClick={openEdit}>Edit</Button>
          {activeCard?.status === 'active' ? (
            <Button size="sm" variant="secondary" loading={busyId === 'card'} onClick={regenerateQr}>New QR</Button>
          ) : (
            <Button size="sm" icon={RiIdCardLine} loading={busyId === 'card'} onClick={() => { setBranchId(staff.branches?.[0]?.branch_id || branches[0]?.branch_id || ''); setIssueFor(true) }}>Issue card</Button>
          )}
          {sessionUser?.role === ROLES.OWNER && staff.status === 'active' && (
            <Button size="sm" variant="danger" loading={busyId === 'status'} onClick={deactivate}>Deactivate</Button>
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <article className="dashboard-card p-4">
          <p className="text-xs uppercase tracking-widest text-slate-500">Email</p>
          <p className="mt-1 text-sm text-slate-200 break-all">{staff.email}</p>
        </article>
        <article className="dashboard-card p-4">
          <p className="text-xs uppercase tracking-widest text-slate-500">Phone</p>
          <p className="mt-1 text-sm text-slate-200">{staff.phone || '—'}</p>
        </article>
        <article className="dashboard-card p-4">
          <p className="text-xs uppercase tracking-widest text-slate-500">Branches</p>
          <p className="mt-1 text-sm text-slate-200">{branchNames.join(', ') || '—'}</p>
        </article>
        <article className="dashboard-card p-4">
          <p className="text-xs uppercase tracking-widest text-slate-500">Joined</p>
          <p className="mt-1 text-sm text-slate-200">{formatDate(staff.createdAt)}</p>
        </article>
        <article className="dashboard-card p-4">
          <p className="text-xs uppercase tracking-widest text-slate-500">Last sign-in</p>
          <p className="mt-1 text-sm text-slate-200">{fmtWhen(staff.lastLoginAt)}</p>
        </article>
        <article className="dashboard-card p-4">
          <p className="text-xs uppercase tracking-widest text-slate-500">MFA</p>
          <p className="mt-1 text-sm text-slate-200">{staff.totpEnabled ? 'Enabled' : 'Not set'}</p>
        </article>
        <article className="dashboard-card p-4">
          <p className="text-xs uppercase tracking-widest text-slate-500">ID card</p>
          <p className="mt-1 font-mono text-sm tracking-widest text-slate-200">{activeCard?.card_number || activeCard?.cardNumber || 'Not issued'}</p>
        </article>
        <article className="dashboard-card p-4">
          <p className="text-xs uppercase tracking-widest text-slate-500">Bookings completed</p>
          <p className="mt-1 text-sm text-slate-200">{stats?.completed ?? '—'}</p>
        </article>
      </div>

      {stats && (
        <div className="grid gap-3 sm:grid-cols-4">
          <article className="dashboard-card p-4"><p className="text-xs text-slate-500">Appointments</p><p className="text-lg text-white">{stats.total_appointments}</p></article>
          <article className="dashboard-card p-4"><p className="text-xs text-slate-500">Revenue</p><p className="text-lg text-white">{money(stats.total_revenue)}</p></article>
          <article className="dashboard-card p-4"><p className="text-xs text-slate-500">Completion</p><p className="text-lg text-white">{stats.completion_rate != null ? `${stats.completion_rate}%` : '—'}</p></article>
          <article className="dashboard-card p-4"><p className="text-xs text-slate-500">Rating</p><p className="text-lg text-white">{stats.rating_count ? Number(stats.avg_rating).toFixed(1) : '—'}</p></article>
        </div>
      )}

      <section className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-white">Staff ID</h2>
            <p className="text-sm text-slate-500">Printed card used to clock in and out at a branch scanner.</p>
          </div>
          {activeCard && (
            <Button size="sm" icon={RiPrinterLine} onClick={() => printIssued(activeCard)}>Print ID</Button>
          )}
        </div>
        {activeCard ? (
          <StaffIdPreview card={{ ...activeCard, jobTitle: dutyOf(staff) }} name={staff.name} />
        ) : (
          <EmptyState icon={RiIdCardLine} title="No ID card issued yet." body="Issue a card so this person can clock in by scanning at a branch device." />
        )}
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold text-white">Coverage</h2>
          <p className="text-sm text-slate-500">Qualify this person for services, set weekly hours, then add leave. Booking only offers slots this engine can honour.</p>
        </div>
        <StaffCoveragePanel userId={userId} branches={staff.branches} />
      </section>

      {holds.length > 0 && (
        <section className="dashboard-card space-y-2 p-5">
          <h2 className="text-sm font-semibold text-white">Active booking holds</h2>
          <ul className="space-y-2 text-sm text-slate-300">
            {holds.map((row) => (
              <li key={row.hold_id}>
                {formatDate(row.scheduled_date)} {formatTime(row.scheduled_time)} · {row.service_name || 'Service'}
                {row.status ? ` · ${row.status}` : ''}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-white">Appointments</h2>
        <TableShell>
          {appointments.length === 0 ? (
            <EmptyState title="No appointments yet." body="Bookings assigned to this person will appear here." />
          ) : (
            <Table
              cols={appointmentCols}
              rows={appointments.map((r) => ({ ...r, id: r.appointment_id }))}
              onRowClick={(r) => navigate(`/app/appointments/${r.appointment_id}`)}
            />
          )}
        </TableShell>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-white">Attendance</h2>
        <TableShell>
          {shifts.length === 0 ? (
            <EmptyState title="No shifts yet." body="Shifts appear when this person scans their ID at a branch scanner." />
          ) : (
            <Table cols={shiftCols} rows={shifts.map((r) => ({ ...r, id: r.shift_id }))} />
          )}
        </TableShell>
      </section>

      {form && (
        <Modal title={`Edit ${form.name}`} eyebrow="People" wide onClose={() => setForm(null)}>
          <form className="space-y-4" onSubmit={saveStaff}>
            <div className="grid md:grid-cols-2 gap-3">
              <FormField label="Full name" required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></FormField>
              <FormField label="Email" required><Input type="email" value={form.email} disabled /></FormField>
              <FormField label="Phone"><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="07xx or +2547xx" /></FormField>
              <FormField label="Role" required>
                <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                  {sessionUser?.role === ROLES.OWNER && <option value="manager">Manager</option>}
                  <option value="staff">General staff</option>
                  {sessionUser?.role === ROLES.OWNER && <option value="dispatch_officer">Dispatch officer</option>}
                </Select>
              </FormField>
            </div>
            <FormField label="Duty" hint="Printed on the ID card.">
              <Input value={form.jobTitle} onChange={(e) => setForm({ ...form, jobTitle: e.target.value })} />
            </FormField>
            <FormField label="Branches">
              <div className="space-y-1">
                {branches.map((b) => (
                  <label key={b.branch_id} className="flex items-center gap-2 text-sm text-slate-300">
                    <input
                      type="checkbox"
                      checked={form.branchIds.includes(b.branch_id)}
                      onChange={(e) => setForm({
                        ...form,
                        branchIds: e.target.checked
                          ? [...form.branchIds, b.branch_id]
                          : form.branchIds.filter((id) => id !== b.branch_id),
                      })}
                    />
                    {b.name}
                  </label>
                ))}
              </div>
            </FormField>
            <FormField label="Photo">
              <input type="file" accept="image/*" onChange={async (e) => {
                const file = e.target.files?.[0]
                if (!file) return
                try {
                  setForm({ ...form, photoUrl: await readPhotoFile(file) })
                } catch {
                  setError('Could not read that photo')
                }
              }} />
              {form.photoUrl && <img src={form.photoUrl} alt="" className="mt-2 w-16 h-16 rounded-full object-cover" />}
            </FormField>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setForm(null)}>Cancel</Button>
              <Button type="submit" loading={busyId === 'form'}>Save</Button>
            </div>
          </form>
        </Modal>
      )}

      {issueFor && (
        <Modal title={`Issue ID card for ${staff.name}`} eyebrow="Staff / Identity" onClose={() => setIssueFor(false)}>
          <div className="space-y-4">
            <FormField label="Home branch">
              <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                {branches.map((b) => <option key={b.branch_id} value={b.branch_id}>{b.name}</option>)}
              </Select>
            </FormField>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setIssueFor(false)}>Cancel</Button>
              <Button loading={busyId === 'card'} onClick={() => issueCard(branchId)}>Issue card</Button>
            </div>
          </div>
        </Modal>
      )}

      {issued && (
        <Modal title="Print this card now" eyebrow="Tenant colours" wide onClose={() => setIssued(null)}>
          <div className="space-y-4">
            <p className="text-sm text-slate-400">The QR is shown once. Print it before closing. Colours come from this tenant’s brand settings.</p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setIssued(null)}>Done</Button>
              <Button icon={RiPrinterLine} onClick={() => printIssued(issued)}>Print ID</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
