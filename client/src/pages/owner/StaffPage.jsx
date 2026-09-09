import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RiAddLine, RiIdCardLine, RiPrinterLine, RiRefreshLine, RiTeamLine } from 'react-icons/ri'
import { TableShell, Table } from '../../components/ui/DataTable'
import Button from '../../components/ui/Button'
import StatusBadge from '../../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { FormField, Input, Select } from '../../components/ui/FormField'
import { PasswordField } from '../../components/ui/PasswordField'
import Modal from '../../components/ui/Modal'
import { ApiError, branchesApi, staffIdApi, tenantsApi, usersApi } from '../../lib/api'
import { initials, readPhotoFile, unwrapList } from '../../lib/owner'
import { printStaffIdCard } from '../../lib/staffIdPrint'
import { useSession } from '../../stores/session'
import { ROLES } from '../../lib/auth'

const EMPTY_STAFF = {
  name: '', email: '', phone: '', role: 'staff', jobTitle: '', password: '', branchIds: [], photoUrl: '',
}

export default function StaffPage() {
  const { user } = useSession()
  const navigate = useNavigate()
  const [staff, setStaff] = useState([])
  const [cards, setCards] = useState([])
  const [branches, setBranches] = useState([])
  const [branding, setBranding] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [issued, setIssued] = useState(null)
  const [issueFor, setIssueFor] = useState(null)
  const [branchId, setBranchId] = useState('')
  const [form, setForm] = useState(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const [usersRes, cardsRes, branchesRes, tenant] = await Promise.all([
        usersApi.list({ limit: 100, status: 'active' }),
        staffIdApi.listCards({ limit: 100 }),
        branchesApi.list({ limit: 100 }),
        tenantsApi.me().catch(() => null),
      ])
      setStaff(unwrapList(usersRes))
      setCards(unwrapList(cardsRes))
      setBranches(unwrapList(branchesRes))
      setBranding(tenant)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load staff')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const cardByUser = useMemo(() => {
    const map = new Map()
    for (const card of cards) {
      if (!map.has(card.user_id) || card.status === 'active') map.set(card.user_id, card)
    }
    return map
  }, [cards])

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return staff
      .filter((u) => u.role !== 'owner')
      .filter((u) => !q || [u.name, u.email, u.role, u.job_title].some((v) => String(v || '').toLowerCase().includes(q)))
      .map((u) => ({ ...u, id: u.user_id, card: cardByUser.get(u.user_id) }))
  }, [staff, search, cardByUser])

  async function saveStaff(event) {
    event.preventDefault()
    setBusyId('form')
    setError(null)
    try {
      const body = {
        name: form.name,
        email: form.email,
        phone: form.phone || undefined,
        role: form.role,
        password: form.password,
        jobTitle: form.jobTitle || undefined,
        photoUrl: form.photoUrl || undefined,
        branchIds: form.branchIds,
      }
      if (form.user_id) {
        await usersApi.update(form.user_id, {
          name: body.name,
          phone: body.phone,
          jobTitle: body.jobTitle,
          photoUrl: body.photoUrl,
          role: body.role,
        })
        const current = form.branch_ids || []
        for (const id of form.branchIds.filter((id) => !current.includes(id))) {
          await usersApi.assignBranch(form.user_id, id)
        }
        for (const id of current.filter((id) => !form.branchIds.includes(id))) {
          await usersApi.removeBranch(form.user_id, id)
        }
      } else {
        await usersApi.create(body)
      }
      setForm(null)
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save staff')
    } finally {
      setBusyId(null)
    }
  }

  async function issueCard(user, selectedBranchId) {
    setBusyId(user.user_id)
    setError(null)
    try {
      const data = await staffIdApi.issue(user.user_id, selectedBranchId ? { branchId: selectedBranchId } : {})
      setIssued({ ...data, staffName: data.staffName || user.name })
      setIssueFor(null)
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not issue ID card')
    } finally {
      setBusyId(null)
    }
  }

  function printIssued(data) {
    printStaffIdCard({
      name: data.staffName || data.name,
      jobTitle: data.jobTitle || data.job_title,
      cardNumber: data.cardNumber,
      branchName: data.branchName || branches.find((b) => b.branch_id === data.branchId)?.name,
      tenantName: data.tenantName || branding?.name,
      joinedAt: data.joinedAt,
      photoUrl: data.photoUrl,
      qrCode: data.qrCode,
      primaryColor: data.primaryColor || branding?.primary_color,
      secondaryColor: data.secondaryColor || branding?.secondary_color,
      logoPath: data.logoPath || branding?.logo_path,
    })
  }

  const cols = [
    {
      key: 'name',
      label: 'Staff Member',
      priority: 'primary',
      mobileSlot: 'title',
      render: (r) => (
        <div className="flex items-center gap-3">
          {r.photo_url ? (
            <img src={r.photo_url} alt="" className="w-8 h-8 rounded-full object-cover" />
          ) : (
            <div className="w-8 h-8 rounded-full bg-indigo-500/15 text-indigo-300 text-xs font-bold flex items-center justify-center">{initials(r.name)}</div>
          )}
          <div>
            <p className="font-medium text-slate-200 text-sm hover:text-indigo-300">{r.name}</p>
            <p className="text-xs text-slate-500">{r.email}</p>
          </div>
        </div>
      ),
    },
    { key: 'duty', label: 'Duty', priority: 'secondary', mobileSlot: 'meta', render: (r) => <span>{r.job_title || (r.role === 'manager' ? 'Manager' : r.role === 'dispatch_officer' ? 'Dispatch officer' : 'General staff')}</span> },
    { key: 'branches', label: 'Branches', priority: 'supporting', mobileSlot: 'expand', render: (r) => r.branch_names || '—' },
    {
      key: 'card',
      label: 'ID Card',
      priority: 'secondary',
      mobileSlot: 'status',
      render: (r) => r.card ? (
        <div>
          <p className="font-mono text-xs tracking-widest text-slate-200">{r.card.card_number}</p>
          <StatusBadge status={r.card.status} />
        </div>
      ) : <span className="text-slate-600 text-xs">Not issued</span>,
    },
    {
      key: 'actions',
      label: '',
      priority: 'primary',
      mobileSlot: 'actions',
      render: (r) => (
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={() => setForm({
            ...EMPTY_STAFF,
            ...r,
            jobTitle: r.job_title || '',
            photoUrl: r.photo_url || '',
            branchIds: r.branch_ids || [],
          })}>Edit</Button>
          {r.card?.status === 'active' ? (
            <Button size="sm" variant="secondary" loading={busyId === r.user_id} onClick={async () => {
              setBusyId(r.user_id)
              try {
                const data = await staffIdApi.regenerate(r.user_id)
                setIssued({ ...data, staffName: r.name, photoUrl: r.photo_url, jobTitle: r.job_title, joinedAt: r.created_at })
                await load()
              } catch (err) {
                setError(err instanceof ApiError ? err.message : 'Could not regenerate QR')
              } finally { setBusyId(null) }
            }}>New QR</Button>
          ) : (
            <Button size="sm" icon={RiIdCardLine} loading={busyId === r.user_id} onClick={() => { setBranchId(r.branch_ids?.[0] || branches[0]?.branch_id || ''); setIssueFor(r) }}>Issue card</Button>
          )}
        </div>
      ),
    },
  ]

  if (loading) return <LoadingState label="Loading staff…" />

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Staff</h1>
          <p className="text-sm text-slate-500 mt-0.5">Click a person to open their full record: profile, coverage, ID card, attendance, and bookings.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" icon={RiRefreshLine} onClick={load}>Refresh</Button>
          <Button icon={RiAddLine} onClick={() => setForm({ ...EMPTY_STAFF })}>Add staff</Button>
        </div>
      </div>

      {error && <ErrorState message={error} />}

      <TableShell search={search} onSearch={setSearch}>
        {rows.length === 0 ? (
          <EmptyState icon={RiTeamLine} title="No staff found." body="Add a manager or general staff member to get started." />
        ) : (
          <Table cols={cols} rows={rows} onRowClick={(r) => navigate(`/app/staff/${r.user_id}`)} />
        )}
      </TableShell>

      {form && (
        <Modal title={form.user_id ? `Edit ${form.name}` : 'Add staff'} eyebrow="People" wide onClose={() => setForm(null)}>
          <form className="space-y-4" onSubmit={saveStaff}>
            <div className="grid md:grid-cols-2 gap-3">
              <FormField label="Full name" required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></FormField>
              <FormField label="Email" required><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required disabled={Boolean(form.user_id)} /></FormField>
              <FormField label="Phone"><Input value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="07xx or +2547xx" /></FormField>
              <FormField label="Role" required>
                <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                  {user?.role === ROLES.OWNER && <option value="manager">Manager</option>}
                  <option value="staff">General staff</option>
                  {user?.role === ROLES.OWNER && <option value="dispatch_officer">Dispatch officer</option>}
                </Select>
              </FormField>
            </div>
            <FormField label="Duty" hint="Printed on the ID card. Initials are used when no photo is added.">
              <Input
                value={form.jobTitle}
                onChange={(e) => setForm({ ...form, jobTitle: e.target.value })}
                placeholder={form.role === 'manager' ? 'Manager' : form.role === 'dispatch_officer' ? 'Dispatch officer' : 'Senior Hair Stylist'}
              />
            </FormField>
            {!form.user_id && (
              <FormField label="Temporary password" required>
                <PasswordField value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" />
              </FormField>
            )}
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
            <FormField label="Photo" hint="Optional. Initials are used when no photo is added.">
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
        <Modal title={`Issue ID card for ${issueFor.name}`} eyebrow="Staff / Identity" onClose={() => setIssueFor(null)}>
          <div className="space-y-4">
            <FormField label="Home branch">
              <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                {branches.map((b) => <option key={b.branch_id} value={b.branch_id}>{b.name}</option>)}
              </Select>
            </FormField>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setIssueFor(null)}>Cancel</Button>
              <Button icon={RiAddLine} loading={busyId === issueFor.user_id} onClick={() => issueCard(issueFor, branchId)}>Issue card</Button>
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
