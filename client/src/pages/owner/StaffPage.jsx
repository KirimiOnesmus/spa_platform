import { useCallback, useEffect, useMemo, useState } from 'react'
import { RiAddLine, RiIdCardLine, RiPrinterLine, RiRefreshLine, RiTeamLine } from 'react-icons/ri'
import { TableShell, Table } from '../../components/ui/DataTable'
import Button from '../../components/ui/Button'
import StatusBadge from '../../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { FormField, Select } from '../../components/ui/FormField'
import { ApiError, branchesApi, staffIdApi, usersApi } from '../../lib/api'

function Modal({ title, eyebrow, children, onClose, wide = false }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className={`w-full ${wide ? 'max-w-xl' : 'max-w-lg'} bg-slate-900 border border-slate-700 rounded-2xl my-8`}>
        <div className="px-6 py-5 border-b border-slate-800 flex items-center justify-between">
          <div>
            {eyebrow && (
              <p className="text-xs uppercase tracking-widest text-indigo-400">{eyebrow}</p>
            )}
            <h2 className="text-lg font-bold text-white mt-1">{title}</h2>
          </div>
          <button type="button" onClick={onClose} className="text-slate-500 hover:text-white text-xl" aria-label="Close">
            ×
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  )
}

function printBadge({ name, cardNumber, branchName, qrCode }) {
  const popup = window.open('', '_blank', 'width=420,height=640')
  if (!popup) return
  popup.document.write(`<!doctype html>
<html><head><title>Staff ID — ${name}</title>
<style>
  body { font-family: Inter, system-ui, sans-serif; background: #f4f1ea; color: #111; margin: 0; padding: 24px; }
  .card { background: #fff; border: 1px solid #ddd; border-radius: 16px; padding: 24px; text-align: center; }
  h1 { font-size: 18px; margin: 0 0 4px; }
  p { margin: 0; color: #555; font-size: 13px; }
  .number { letter-spacing: 0.3em; font-size: 16px; font-weight: 700; margin: 16px 0; }
  img { width: 220px; height: 220px; }
</style></head>
<body>
  <div class="card">
    <p>STAFF IDENTITY</p>
    <h1>${name}</h1>
    <p>${branchName || ''}</p>
    ${qrCode ? `<img src="${qrCode}" alt="Staff QR code" />` : ''}
    <p class="number">${cardNumber}</p>
    <p>Present this card at the branch scanner to clock in and out.</p>
  </div>
  <script>window.onload = () => window.print()</script>
</body></html>`)
  popup.document.close()
}

export default function StaffPage() {
  const [staff, setStaff] = useState([])
  const [cards, setCards] = useState([])
  const [branches, setBranches] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [issued, setIssued] = useState(null)
  const [issueFor, setIssueFor] = useState(null)
  const [branchId, setBranchId] = useState('')

  const load = useCallback(async () => {
    setError(null)
    try {
      const [usersRes, cardsRes, branchesRes] = await Promise.all([
        usersApi.list({ limit: 100, status: 'active' }),
        staffIdApi.listCards({ limit: 100 }),
        branchesApi.list({ limit: 100 }),
      ])
      setStaff(usersRes.data ?? usersRes)
      setCards(cardsRes.data ?? cardsRes)
      setBranches(branchesRes.data ?? branchesRes)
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
    return (Array.isArray(staff) ? staff : [])
      .filter((u) => u.role !== 'owner')
      .filter((u) => {
        if (!q) return true
        return [u.name, u.email, u.role].some((v) => String(v || '').toLowerCase().includes(q))
      })
      .map((u) => ({ ...u, id: u.user_id, card: cardByUser.get(u.user_id) }))
  }, [staff, search, cardByUser])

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

  async function regenerate(user) {
    setBusyId(user.user_id)
    setError(null)
    try {
      const data = await staffIdApi.regenerate(user.user_id)
      setIssued({ ...data, staffName: user.name })
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not regenerate QR')
    } finally {
      setBusyId(null)
    }
  }

  async function deactivate(user) {
    if (!window.confirm(`Deactivate the ID card for ${user.name}? The printed QR will stop working immediately.`)) return
    setBusyId(user.user_id)
    setError(null)
    try {
      await staffIdApi.deactivate(user.user_id, { status: 'inactive' })
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not deactivate card')
    } finally {
      setBusyId(null)
    }
  }

  const cols = [
    {
      key: 'name',
      label: 'Staff Member',
      render: (r) => (
        <div>
          <p className="font-medium text-slate-200 text-sm">{r.name}</p>
          <p className="text-xs text-slate-500">{r.email}</p>
        </div>
      ),
    },
    { key: 'role', label: 'Role', render: (r) => <span className="capitalize">{String(r.role).replace('_', ' ')}</span> },
    {
      key: 'card',
      label: 'ID Card',
      render: (r) => r.card ? (
        <div>
          <p className="font-mono text-xs tracking-widest text-slate-200">{r.card.card_number}</p>
          <StatusBadge status={r.card.status} />
        </div>
      ) : (
        <span className="text-slate-600 text-xs">Not issued</span>
      ),
    },
    {
      key: 'actions',
      label: '',
      render: (r) => (
        <div className="flex justify-end gap-2">
          {r.card?.status === 'active' ? (
            <>
              <Button size="sm" variant="secondary" loading={busyId === r.user_id} onClick={() => regenerate(r)}>
                New QR
              </Button>
              <Button size="sm" variant="danger" loading={busyId === r.user_id} onClick={() => deactivate(r)}>
                Deactivate
              </Button>
            </>
          ) : (
            <Button
              size="sm"
              icon={RiIdCardLine}
              loading={busyId === r.user_id}
              onClick={() => {
                setBranchId(branches[0]?.branch_id ?? '')
                setIssueFor(r)
              }}
            >
              Issue card
            </Button>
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
          <p className="text-sm text-slate-500 mt-0.5">
            Issue printable ID cards. Staff scan the QR at a branch scanner to clock in and out.
          </p>
        </div>
        <Button variant="secondary" icon={RiRefreshLine} onClick={load}>Refresh</Button>
      </div>

      {error && <ErrorState message={error} />}

      <TableShell search={search} onSearch={setSearch}>
        {rows.length === 0 ? (
          <EmptyState icon={RiTeamLine} title="No staff found." body="Try a different search, or add staff first." />
        ) : (
          <Table cols={cols} rows={rows} />
        )}
      </TableShell>

      {issueFor && (
        <Modal title={`Issue ID card for ${issueFor.name}`} eyebrow="Staff / Identity" onClose={() => setIssueFor(null)}>
          <div className="space-y-4">
            <FormField label="Home branch" hint="The card will only clock in at this branch's scanner.">
              <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                {branches.map((b) => (
                  <option key={b.branch_id} value={b.branch_id}>{b.name}</option>
                ))}
              </Select>
            </FormField>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setIssueFor(null)}>Cancel</Button>
              <Button icon={RiAddLine} loading={busyId === issueFor.user_id} onClick={() => issueCard(issueFor, branchId)}>
                Issue card
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {issued && (
        <Modal title="Print this card now" eyebrow="Shown once" wide onClose={() => setIssued(null)}>
          <div className="space-y-4">
            <p className="text-sm text-slate-400">
              The QR code is the credential. It is not stored and cannot be retrieved later — print or save it before closing.
            </p>
            <div className="rounded-2xl border border-slate-800 bg-slate-950/50 p-6 text-center">
              {issued.qrCode && (
                <img src={issued.qrCode} alt="Staff ID QR code" className="mx-auto w-52 h-52 rounded-xl bg-white p-2" />
              )}
              <p className="mt-4 text-white font-semibold">{issued.staffName}</p>
              <p className="font-mono tracking-[0.35em] text-slate-300 mt-2">{issued.cardNumber}</p>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setIssued(null)}>Done</Button>
              <Button
                icon={RiPrinterLine}
                onClick={() => printBadge({
                  name: issued.staffName,
                  cardNumber: issued.cardNumber,
                  branchName: branches.find((b) => b.branch_id === issued.branchId)?.name,
                  qrCode: issued.qrCode,
                })}
              >
                Print
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
