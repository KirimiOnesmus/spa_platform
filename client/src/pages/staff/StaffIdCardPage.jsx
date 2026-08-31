import { useEffect, useState } from 'react'
import { RiDownloadLine, RiIdCardLine } from 'react-icons/ri'
import Button from '../../components/ui/Button'
import StaffIdPreview from '../../components/ops/StaffIdPreview'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, staffIdApi } from '../../lib/api'
import { printStaffIdCard } from '../../lib/staffIdPrint'
import { useSession } from '../../stores/session'

export default function StaffIdCardPage() {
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

  if (loading) return <LoadingState label="Loading your ID card…" />
  if (error) return <ErrorState message={error} />

  const active = cards.find((c) => c.status === 'active') || cards[0]

  if (!active) {
    return (
      <EmptyState
        icon={RiIdCardLine}
        title="No ID card issued yet."
        body="Ask an owner or manager to issue your staff ID card. You will use the printed QR to clock in and out."
      />
    )
  }

  function download() {
    printStaffIdCard({
      name: active.staffName || user?.name,
      jobTitle: active.jobTitle,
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
    <div className="mx-auto max-w-full space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">My ID card</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Front and back in print layout. Download places both faces on a single page.
          </p>
        </div>
        <Button size="sm" icon={RiDownloadLine} onClick={download}>Download ID</Button>
      </div>
      <StaffIdPreview card={active} name={user?.name} />
    </div>
  )
}
