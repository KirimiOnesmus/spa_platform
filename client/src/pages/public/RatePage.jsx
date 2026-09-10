import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { RiCheckboxCircleLine } from 'react-icons/ri'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import { FormField, Input, Textarea } from '../../components/ui/FormField'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, publicApi } from '../../lib/api'

export default function RatePage() {
  const { token } = useParams()
  const [payload, setPayload] = useState(null)
  const [error, setError] = useState(null)
  const [done, setDone] = useState(null)
  const [score, setScore] = useState(5)
  const [comment, setComment] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const data = await publicApi.getRating(token)
        if (!cancelled) setPayload(data)
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'This link is invalid or has expired')
      }
    }
    load()
    return () => { cancelled = true }
  }, [token])

  async function submitService(event) {
    event.preventDefault()
    setBusy(true)
    try {
      const res = await publicApi.submitRating(token, { score: Number(score), comment: comment || undefined })
      setDone(res.message || 'Thank you for your feedback.')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save your review')
    } finally {
      setBusy(false)
    }
  }

  async function confirm(action) {
    setBusy(true)
    try {
      await publicApi.confirmOrder(token, {
        code,
        action,
        score: Number(score),
        comment: comment || undefined,
      })
      setDone(action === 'return' ? 'Return recorded. Thank you.' : 'Order marked as received. Thank you.')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not confirm this order')
    } finally {
      setBusy(false)
    }
  }

  if (!payload && !error) return <LoadingState label="Opening your review link…" />
  if (done) {
    return (
      <div className="min-h-screen bg-slate-950 p-8 text-center text-white">
        <div className="mx-auto flex max-w-md flex-col items-center gap-3">
          <RiCheckboxCircleLine className="text-4xl text-emerald-400" aria-hidden />
          <h1 className="page-title">{done}</h1>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200">
      <div className="mx-auto max-w-lg space-y-5 p-6">
        <PageHeader
          title={payload?.kind === 'product' ? 'Confirm your delivery' : 'How was your visit?'}
        />
        {error && <ErrorState message={error} />}
        {payload?.kind === 'service' && (
          <form className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5" onSubmit={submitService}>
            <p className="text-sm text-slate-400">{payload.serviceName} at {payload.branchName}</p>
            <FormField label="Rating">
              <Input type="number" min="1" max="5" value={score} onChange={(e) => setScore(e.target.value)} />
            </FormField>
            <FormField label="Comment (optional)"><Textarea value={comment} onChange={(e) => setComment(e.target.value)} /></FormField>
            <Button type="submit" loading={busy}>Send feedback</Button>
          </form>
        )}
        {payload?.kind === 'product' && (
          <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">{payload.branchName} · {payload.courierName || 'Courier'}</p>
            <ul className="text-sm text-slate-300">
              {(payload.items || []).map((item) => <li key={item.sku}>{item.productName} · {item.sku || 'no sku'}</li>)}
            </ul>
            <FormField label="Scan or enter item code">
              <Input value={code} onChange={(e) => setCode(e.target.value)} required />
            </FormField>
            <FormField label="Rating">
              <Input type="number" min="1" max="5" value={score} onChange={(e) => setScore(e.target.value)} />
            </FormField>
            <FormField label="Comment (optional)"><Textarea value={comment} onChange={(e) => setComment(e.target.value)} /></FormField>
            <div className="flex gap-2">
              <Button loading={busy} disabled={!code.trim()} onClick={() => confirm('complete')}>Received</Button>
              <Button variant="secondary" loading={busy} disabled={!code.trim()} onClick={() => confirm('return')}>Return</Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
