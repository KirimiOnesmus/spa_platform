import { useEffect, useState } from 'react'
import { RiIdCardLine } from 'react-icons/ri'
import StatusBadge from '../../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, staffIdApi } from '../../lib/api'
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
        body="Ask a manager to issue your staff ID card. You will use the printed QR to clock in and out."
      />
    )
  }

  return (
    <div className="max-w-md space-y-5">
      <div>
        <h1 className="text-xl font-bold text-white">My ID Card</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Present the printed QR at your branch scanner to clock in and out. The QR itself is not stored here after printing.
        </p>
      </div>

      <article className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs uppercase tracking-widest text-slate-500">Card number</p>
            <p className="mt-1 font-mono tracking-[0.35em] text-lg text-white">{active.card_number}</p>
          </div>
          <StatusBadge status={active.status} />
        </div>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-xs uppercase tracking-widest text-slate-500">Branch</p>
            <p className="mt-1 text-slate-200">{active.branch_name || '—'}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-widest text-slate-500">Issued</p>
            <p className="mt-1 text-slate-200">
              {active.issued_at ? new Date(active.issued_at).toLocaleDateString('en-KE') : '—'}
            </p>
          </div>
        </div>
      </article>
    </div>
  )
}
