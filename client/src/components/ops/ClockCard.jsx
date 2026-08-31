import { useCallback, useEffect, useState } from 'react'
import { RiTimeLine } from 'react-icons/ri'
import Button from '../ui/Button'
import { ApiError, attendanceApi } from '../../lib/api'

function formatWorked(minutes) {
  const safe = Math.max(0, Number(minutes) || 0)
  const h = Math.floor(safe / 60)
  const m = safe % 60
  return `${h}h ${String(m).padStart(2, '0')}m`
}

export default function ClockCard() {
  const [shift, setShift] = useState(null)
  const [loadedAt, setLoadedAt] = useState(Date.now())
  const [now, setNow] = useState(Date.now())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    try {
      setShift(await attendanceApi.me())
      setLoadedAt(Date.now())
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load clock status')
    }
  }, [])

  useEffect(() => { load() }, [load])
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000)
    const poll = setInterval(load, 15000)
    return () => { clearInterval(tick); clearInterval(poll) }
  }, [load])

  const extra = shift?.clockedIn && !shift.onBreak ? Math.floor((now - loadedAt) / 60000) : 0
  const worked = (shift?.workedMinutes || 0) + extra

  async function toggleBreak(breakType, action) {
    setBusy(true)
    try {
      const data = await attendanceApi.toggleBreak({ breakType, action })
      if (data) setShift(data)
      else await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update break')
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="dashboard-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-400">Hours on shift</p>
          <h2 className="mt-1 text-lg font-bold text-white">
            {shift?.clockedIn ? formatWorked(worked) : 'Not clocked in'}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {shift?.onBreak
              ? `On ${shift.breakType} break`
              : shift?.clockedIn
                ? 'Hours exclude tea and lunch breaks. Scan your badge at the branch scanner to clock out.'
                : 'Scan your staff badge at the designated branch scanner to clock in.'}
          </p>
        </div>
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-400">
          <RiTimeLine />
        </div>
      </div>
      {error && <p className="mt-3 text-xs text-red-400">{error}</p>}
      {shift?.clockedIn && !shift.onBreak && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" loading={busy} onClick={() => toggleBreak('tea', 'start')}>Tea break</Button>
          <Button size="sm" variant="secondary" loading={busy} onClick={() => toggleBreak('lunch', 'start')}>Lunch break</Button>
        </div>
      )}
      {shift?.onBreak && (
        <div className="mt-4">
          <Button size="sm" loading={busy} onClick={() => toggleBreak(shift.breakType || 'tea', 'end')}>
            End {shift.breakType} break
          </Button>
        </div>
      )}
    </article>
  )
}
