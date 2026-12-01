import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { RiAddLine, RiCalendarLine, RiDownloadLine, RiTimeLine } from 'react-icons/ri'
import { TableShell, Table } from '../../components/ui/DataTable'
import StatusBadge from '../../components/ui/StatusBadge'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { FormField, Input, Select, Textarea } from '../../components/ui/FormField'
import Drawer from '../../components/ui/Drawer'
import Modal from '../../components/ui/Modal'
import { ApiError, appointmentsApi, bookingHoldsApi, branchesApi, servicesApi } from '../../lib/api'
import { formatDate, formatTime, initials, money, nowTime, printHtml, publicBookingRef, todayIso, addDaysIso, unwrapList, useAutoRefresh } from '../../lib/owner'

const EMPTY_APPT = {
  bookingSource: 'walk_in',
  branchId: '',
  serviceId: '',
  staffId: '',
  scheduledDate: todayIso(),
  scheduledTime: nowTime(),
  customerName: '',
  customerPhone: '',
  customerEmail: '',
  notes: '',
}

export default function AppointmentsPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [rows, setRows] = useState([])
  const [branches, setBranches] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')
  const [branchId, setBranchId] = useState('')
  const [availBranch, setAvailBranch] = useState('')
  const [from, setFrom] = useState(todayIso())
  const [to, setTo] = useState(addDaysIso(todayIso(), 30))
  const [form, setForm] = useState(null)
  const [branchServices, setBranchServices] = useState([])
  const [staffBoard, setStaffBoard] = useState([])
  const [busy, setBusy] = useState(false)
  const [holds, setHolds] = useState([])
  const [stkNotice, setStkNotice] = useState(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const [apptRes, holdRes] = await Promise.all([
        appointmentsApi.list({ limit: 200, branchId: branchId || undefined, from, to }),
        bookingHoldsApi.list({ branchId: branchId || undefined }).catch(() => []),
      ])
      setRows(unwrapList(apptRes).map((r) => ({ ...r, id: r.appointment_id })))
      setHolds(unwrapList(holdRes))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load appointments')
    } finally {
      setLoading(false)
    }
  }, [branchId, from, to])

  useEffect(() => {
    branchesApi.list({ limit: 100 }).then((branchRes) => {
      const list = unwrapList(branchRes)
      setBranches(list)
      setAvailBranch((current) => current || list[0]?.branch_id || '')
    }).catch((err) => {
      setError(err instanceof ApiError ? err.message : 'Could not load branches')
    })
  }, [])

  useEffect(() => { load() }, [load])
  useAutoRefresh(load, 8000)

  useEffect(() => {
    if (searchParams.get('create') !== '1' || branches.length === 0) return
    openCreate()
    const next = new URLSearchParams(searchParams)
    next.delete('create')
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams, branches.length])

  const availabilityBranch = form?.branchId || availBranch

  const loadAvailability = useCallback(async () => {
    if (!availabilityBranch) { setStaffBoard([]); return }
    try {
      const data = await appointmentsApi.staffAvailability({
        branchId: availabilityBranch,
        date: form?.scheduledDate || todayIso(),
        time: form?.scheduledTime || nowTime(),
        serviceId: form?.serviceId || undefined,
      })
      setStaffBoard(data?.staff ?? data?.data?.staff ?? [])
    } catch {
      setStaffBoard([])
    }
  }, [availabilityBranch, form?.scheduledDate, form?.scheduledTime, form?.serviceId])

  useEffect(() => { loadAvailability() }, [loadAvailability])
  useAutoRefresh(loadAvailability, 20000, Boolean(availabilityBranch))

  useEffect(() => {
    if (!form?.branchId) { setBranchServices([]); return }
    servicesApi.listByBranch(form.branchId).then((res) => {
      const list = unwrapList(res)
      setBranchServices(list)
      setForm((current) => current && !current.serviceId && list[0] ? { ...current, serviceId: list[0].service_id } : current)
    }).catch(() => setBranchServices([]))
  }, [form?.branchId])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return rows
    return rows.filter((r) => [r.customer_name, r.service_name, r.staff_name, r.branch_name, publicBookingRef(r.appointment_id), r.appointment_id].some((v) => String(v || '').toLowerCase().includes(q)))
  }, [rows, search])

  const cols = [
    { key: 'id', label: 'Ref', priority: 'supporting', mobileSlot: 'expand', render: (r) => <span className="font-mono text-xs text-indigo-300">{publicBookingRef(r.appointment_id)}</span> },
    { key: 'customer', label: 'Customer', priority: 'primary', mobileSlot: 'title', render: (r) => <span className="font-medium text-slate-200">{r.customer_name}</span> },
    { key: 'price', label: 'Price', priority: 'primary', mobileSlot: 'value', align: 'right', render: (r) => <span className="text-emerald-400">{money(r.price)}</span> },
    { key: 'status', label: 'Status', priority: 'primary', mobileSlot: 'status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'when', label: 'When', priority: 'secondary', mobileSlot: 'meta', render: (r) => <span className="flex items-center gap-1.5"><RiTimeLine className="text-slate-600" />{formatDate(r.scheduled_date)} {formatTime(r.scheduled_time)}</span> },
    { key: 'service', label: 'Service', priority: 'secondary', mobileSlot: 'expand', render: (r) => r.service_name },
    { key: 'staff', label: 'Staff', priority: 'supporting', mobileSlot: 'expand', render: (r) => r.staff_name || <span className="text-amber-400">Unassigned</span> },
    { key: 'branch', label: 'Branch', priority: 'supporting', mobileSlot: 'expand', render: (r) => r.branch_name },
    { key: 'source', label: 'Source', priority: 'supporting', mobileSlot: 'expand', render: (r) => r.booking_source ? String(r.booking_source).replace('_', ' ') : '—' },
  ]

  function downloadReport() {
    printHtml('Appointments report', `
      <h1>Appointments</h1>
      <p>${from} to ${to}${branchId ? ` · ${branches.find((b) => b.branch_id === branchId)?.name}` : ''}</p>
      <table><thead><tr><th>Date</th><th>Time</th><th>Customer</th><th>Service</th><th>Staff</th><th>Branch</th><th>Status</th></tr></thead>
      <tbody>${filtered.map((r) => `<tr><td>${formatDate(r.scheduled_date)}</td><td>${formatTime(r.scheduled_time)}</td><td>${r.customer_name}</td><td>${r.service_name}</td><td>${r.staff_name || ''}</td><td>${r.branch_name}</td><td>${r.status}</td></tr>`).join('')}</tbody></table>
    `)
  }

  function openCreate(source = 'walk_in', staffId = '') {
    const nextBranch = availBranch || branchId || branches[0]?.branch_id || ''
    setForm({
      ...EMPTY_APPT,
      bookingSource: source,
      branchId: nextBranch,
      staffId,
      scheduledDate: todayIso(),
      scheduledTime: nowTime(),
    })
  }

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      if (form.bookingSource === 'online') {
        if (!form.staffId) {
          setError('Online M-Pesa bookings need a named staff member so the slot can be held.')
          setBusy(false)
          return
        }
        const hold = await bookingHoldsApi.create({
          branchId: form.branchId,
          serviceId: form.serviceId,
          staffId: form.staffId,
          scheduledDate: form.scheduledDate,
          scheduledTime: form.scheduledTime.length === 5 ? `${form.scheduledTime}:00` : form.scheduledTime,
          customerName: form.customerName,
          customerPhone: form.customerPhone,
          customerEmail: form.customerEmail || undefined,
        })
        try {
          const stk = await bookingHoldsApi.sendStk(hold.hold_id, {
            phone: form.customerPhone,
            customerName: form.customerName,
          })
          setStkNotice({
            name: form.customerName,
            phone: form.customerPhone,
            amount: stk.amount,
            expiresAt: stk.expiresAt || hold.expires_at,
          })
        } catch (stkErr) {
          setError(stkErr instanceof ApiError ? stkErr.message : 'Slot is held, but M-Pesa could not be started. Check payment accounts, then retry from the held-slot list.')
        }
        setForm(null)
        await load()
        return
      }
      await appointmentsApi.create({
        branchId: form.branchId,
        serviceId: form.serviceId,
        staffId: form.staffId || undefined,
        scheduledDate: form.scheduledDate,
        scheduledTime: form.scheduledTime.length === 5 ? `${form.scheduledTime}:00` : form.scheduledTime,
        customerName: form.customerName,
        customerPhone: form.customerPhone,
        customerEmail: form.customerEmail || undefined,
        notes: form.notes || undefined,
        bookingSource: form.bookingSource,
      })
      setForm(null)
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create appointment')
    } finally {
      setBusy(false)
    }
  }

  const freeStaff = staffBoard.filter((s) => s.isFree)
  const busyStaff = staffBoard.filter((s) => !s.isFree)

  if (loading) return <LoadingState label="Loading appointments…" />

  return (
    <div className="space-y-5">
      <PageHeader
        title="Appointments"
        lede={`${filtered.length} bookings in this range · auto-refreshing`}
        actions={
          <>
            <Button variant="secondary" icon={RiDownloadLine} onClick={downloadReport}>Report</Button>
            <Button variant="secondary" onClick={() => openCreate('phone')}>Phone booking</Button>
            <Button variant="secondary" onClick={() => openCreate('online')}>Online / M-Pesa</Button>
            <Button icon={RiAddLine} onClick={() => openCreate('walk_in')}>Walk-in</Button>
          </>
        }
      />
      {error && <ErrorState message={error} />}
      {holds.length > 0 && (
        <section className="dashboard-card space-y-3 p-5">
          <div>
            <h2 className="text-sm font-semibold text-white">Held slots waiting for M-Pesa</h2>
            <p className="text-xs text-slate-500">These expire after 10 minutes if the PIN is not entered. The appointment is created only after a verified callback.</p>
          </div>
          <ul className="space-y-2 text-sm text-slate-300">
            {holds.map((h) => (
              <li key={h.hold_id} className="flex flex-wrap items-center justify-between gap-3">
                <span>
                  {h.staff_name} · {h.service_name} · {formatDate(h.scheduled_date)} {formatTime(h.scheduled_time)}
                  <span className="text-slate-500"> · until {new Date(h.expires_at).toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit' })}</span>
                </span>
                <Button size="sm" variant="ghost" onClick={async () => {
                  try {
                    await bookingHoldsApi.release(h.hold_id)
                    await load()
                  } catch (err) {
                    setError(err instanceof ApiError ? err.message : 'Could not release hold')
                  }
                }}>Release</Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="flex flex-wrap gap-3">
        <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
          <option value="">All branches</option>
          {branches.map((b) => <option key={b.branch_id} value={b.branch_id}>{b.name}</option>)}
        </Select>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-slate-200" />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-slate-200" />
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div>
            <p className="text-sm font-semibold text-white">Staff available now</p>
            <p className="text-xs text-slate-500">Assign a walk-in or phone booking to someone who is free.</p>
          </div>
          <Select value={availBranch} onChange={(e) => setAvailBranch(e.target.value)} disabled={Boolean(form)}>
            {branches.map((b) => <option key={b.branch_id} value={b.branch_id}>{b.name}</option>)}
          </Select>
        </div>
        {staffBoard.length === 0 ? (
          <p className="text-sm text-slate-500">No staff assigned to this branch yet.</p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {staffBoard.map((s) => (
              <button
                key={s.userId}
                type="button"
                onClick={() => openCreate('walk_in', s.isFree ? s.userId : '')}
                className="text-left rounded-xl border border-slate-800 bg-slate-950/60 p-3 hover:border-indigo-500/40"
              >
                <div className="flex items-center gap-3">
                  {s.photoUrl
                    ? <img src={s.photoUrl} alt="" className="h-9 w-9 rounded-full object-cover" />
                    : <span className="h-9 w-9 rounded-full bg-slate-800 text-xs text-slate-300 flex items-center justify-center">{initials(s.name)}</span>}
                  <div className="min-w-0">
                    <p className="text-sm text-white truncate">{s.name}</p>
                    <p className="text-xs text-slate-500">{s.jobTitle || s.role}</p>
                  </div>
                  <StatusBadge status={s.isFree ? 'Free' : 'Busy'} />
                </div>
                {!s.isFree && s.current && (
                  <p className="mt-2 text-xs text-slate-500 truncate">With {s.current.customerName} · {s.current.serviceName}</p>
                )}
              </button>
            ))}
          </div>
        )}
        <p className="text-xs text-slate-600 mt-3">{freeStaff.length} free · {busyStaff.length} with an appointment</p>
      </div>

      <TableShell search={search} onSearch={setSearch}>
        {filtered.length === 0 ? (
          <EmptyState icon={RiCalendarLine} title="No appointments in this range." body="Website bookings often sit on a future date. Widen From / To to see them." />
        ) : (
          <Table cols={cols} rows={filtered} onRowClick={(r) => navigate(`/app/appointments/${r.appointment_id}`)} />
        )}
      </TableShell>

      {form && (
        <Drawer title={form.bookingSource === 'online' ? 'Online M-Pesa booking' : form.bookingSource === 'phone' ? 'Phone appointment' : 'Walk-in appointment'} eyebrow="New appointment" onClose={() => setForm(null)}>
          <form className="space-y-4" onSubmit={save}>
            <div className="grid grid-cols-1 gap-3">
              <FormField label="Source">
                <Select value={form.bookingSource} onChange={(e) => setForm({ ...form, bookingSource: e.target.value })}>
                  <option value="walk_in">Walk-in</option>
                  <option value="phone">Phone</option>
                  <option value="online">Online / M-Pesa</option>
                </Select>
              </FormField>
              <FormField label="Branch" required>
                <Select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value, serviceId: '', staffId: '' })} required>
                  {branches.map((b) => <option key={b.branch_id} value={b.branch_id}>{b.name}</option>)}
                </Select>
              </FormField>
              <FormField label="Service" required>
                <Select value={form.serviceId} onChange={(e) => setForm({ ...form, serviceId: e.target.value })} required>
                  <option value="">Select service</option>
                  {branchServices.map((s) => <option key={s.service_id} value={s.service_id}>{s.name}</option>)}
                </Select>
              </FormField>
              <FormField label="Staff" hint={form.bookingSource === 'online' ? 'Required. The slot is held for this person until payment is confirmed.' : 'Only qualified, scheduled staff can be selected for this service.'}>
                <Select value={form.staffId} onChange={(e) => setForm({ ...form, staffId: e.target.value })} required={form.bookingSource === 'online'}>
                  <option value="">Unassigned</option>
                  {staffBoard.map((s) => (
                    <option key={s.userId} value={s.userId} disabled={!s.isFree && form.staffId !== s.userId}>
                      {s.name}{s.isFree ? ' · free' : ' · busy'}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Date"><Input type="date" value={form.scheduledDate} onChange={(e) => setForm({ ...form, scheduledDate: e.target.value })} required /></FormField>
              <FormField label="Time"><Input type="time" value={form.scheduledTime} onChange={(e) => setForm({ ...form, scheduledTime: e.target.value })} required /></FormField>
              <FormField label="Customer name" required><Input value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} required /></FormField>
              <FormField label="Phone" required><Input value={form.customerPhone} onChange={(e) => setForm({ ...form, customerPhone: e.target.value })} required placeholder="07xx or +2547xx" /></FormField>
            </div>
            <FormField label="Notes"><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></FormField>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setForm(null)}>Cancel</Button>
              <Button type="submit" loading={busy}>{form.bookingSource === 'online' ? 'Hold slot and send STK' : 'Save appointment'}</Button>
            </div>
          </form>
        </Drawer>
      )}

      {stkNotice && (
        <Modal title="M-Pesa PIN requested" eyebrow="Payment" onClose={() => setStkNotice(null)}>
          <div className="space-y-3 text-sm text-slate-300">
            <p>
              A payment request was sent to {stkNotice.phone} for {stkNotice.name}.
              {stkNotice.amount != null ? ` Amount ${money(stkNotice.amount)}.` : ''}
            </p>
            <p className="text-slate-500">
              The appointment is created only after Safaricom confirms the PIN. The slot is held until {stkNotice.expiresAt ? new Date(stkNotice.expiresAt).toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit' }) : 'the 10-minute window ends'}.
            </p>
            <div className="flex justify-end">
              <Button onClick={() => setStkNotice(null)}>Done</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
