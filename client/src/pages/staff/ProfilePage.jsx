import { useEffect, useState } from 'react'
import { RiDownloadLine, RiIdCardLine } from 'react-icons/ri'
import Button from '../../components/ui/Button'
import StaffIdPreview from '../../components/ops/StaffIdPreview'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, staffIdApi } from '../../lib/api'
import { printStaffIdCard } from '../../lib/staffIdPrint'
import { useSession } from '../../stores/session'
import { ROLES } from '../../lib/auth'

const ROLE_LABEL = {
  [ROLES.STAFF]: 'Staff',
  [ROLES.DISPATCH]: 'Dispatch officer',
  [ROLES.MANAGER]: 'Manager',
  [ROLES.OWNER]: 'Owner',
}

export default function ProfilePage() {
  const { user } = useSession()
  const [cards, setCards] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!user?.id) {
        setLoading(false)
        return
      }
      try {
        const data = await staffIdApi.getCard(user.id)
        if (!cancelled) setCards(Array.isArray(data) ? data : [])
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'Could not load your ID card')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [user?.id])

  const active = cards.find((c) => c.status === 'active') || cards[0]
  const duty = active?.jobTitle || user?.jobTitle || ROLE_LABEL[user?.role] || user?.role

  function download() {
    if (!active) return
    printStaffIdCard({
      name: active.staffName || user?.name,
      jobTitle: duty,
      cardNumber: active.card_number || active.cardNumber,
      branchName: active.branch_name || active.branchName,
      tenantName: active.tenantName,
      joinedAt: active.joinedAt,
      photoUrl: active.photoUrl,
      qrCode: active.qrCode,
      primaryColor: active.primaryColor,
      secondaryColor: active.secondaryColor,
      logoPath: active.logoPath,
    })
  }

  return (
    <div className="mx-auto max-w-full space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">My profile</h1>
        <p className="mt-0.5 text-sm text-slate-500">View only. Your ID is shown as it prints: front and back. Download places both faces on one page.</p>
      </div>

      <article className="dashboard-card grid gap-4 p-5 sm:grid-cols-2">
        <div>
          <p className="text-xs uppercase tracking-widest text-slate-500">Name</p>
          <p className="mt-1 text-slate-200">{user?.name}</p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-widest text-slate-500">Role</p>
          <p className="mt-1 text-slate-200">{duty}</p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-widest text-slate-500">Email</p>
          <p className="mt-1 text-slate-200">{user?.email}</p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-widest text-slate-500">Phone</p>
          <p className="mt-1 text-slate-200">{user?.phone || '—'}</p>
        </div>
      </article>

      {loading && <LoadingState label="Loading your ID card…" />}
      {error && <ErrorState message={error} />}

      {!loading && !error && !active && (
        <EmptyState
          icon={RiIdCardLine}
          title="No ID card issued yet."
          body="Ask an owner or manager to issue your staff ID card. You will use the printed QR to clock in and out."
        />
      )}

      {active && (
        <section className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-white">Staff ID</h2>
              <p className="text-sm text-slate-500">Print preview. Front and back as they appear on the card.</p>
            </div>
            <Button size="sm" icon={RiDownloadLine} onClick={download}>Download ID</Button>
          </div>
          <StaffIdPreview card={{ ...active, jobTitle: duty }} name={user?.name} />
        </section>
      )}
    </div>
  )
}
