import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import Button from '../../components/ui/Button'
import { FormField, Input } from '../../components/ui/FormField'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, publicApi } from '../../lib/api'

export default function CheckoutPage() {
  const { token } = useParams()
  const [payload, setPayload] = useState(null)
  const [error, setError] = useState(null)
  const [phone, setPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const [prompted, setPrompted] = useState(false)
  const [verified, setVerified] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const data = await publicApi.getCheckout(token)
        if (!cancelled) {
          setPayload(data)
          setVerified(Boolean(data.verified || data.confirmed))
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'This checkout link is invalid or has expired')
      }
    }
    load()
    return () => { cancelled = true }
  }, [token])

  useEffect(() => {
    if (!prompted || verified) return undefined
    const timer = setInterval(async () => {
      try {
        const status = await publicApi.checkoutStatus(token)
        if (status.verified || status.confirmed) {
          setVerified(true)
          setPayload((current) => ({ ...current, ...status }))
        }
      } catch {
        /* keep polling until the link expires */
      }
    }, 4000)
    return () => clearInterval(timer)
  }, [prompted, token, verified])

  async function pay(event) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await publicApi.startCheckout(token, { phone })
      setPrompted(true)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not start payment on this page')
    } finally {
      setBusy(false)
    }
  }

  if (!payload && !error) return <LoadingState label="Opening your checkout link…" />

  if (verified) {
    return (
      <div className="min-h-screen bg-slate-950 p-8 text-center text-white">
        <h1 className="text-2xl font-bold">Payment received</h1>
        <p className="mt-2 text-slate-400">The salon will only treat this as booked after the system verifies it.</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200">
      <div className="mx-auto max-w-lg space-y-5 p-6">
        <h1 className="text-2xl font-bold text-white">Pay for your hold</h1>
        <p className="text-sm text-slate-400">
          Payment happens here, not in chat. Complete the prompt on your phone.
        </p>
        {error && <ErrorState message={error} />}
        {payload && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-2 text-sm">
            <p className="text-white font-medium">{payload.serviceName}</p>
            <p className="text-slate-400">{payload.branchName}{payload.staffName ? ` · ${payload.staffName}` : ''}</p>
            <p className="text-slate-400">
              {payload.scheduledDate} {payload.scheduledTime ? String(payload.scheduledTime).slice(0, 5) : ''}
            </p>
            <p className="text-white">
              {payload.amount != null ? `KES ${Number(payload.amount).toLocaleString()}` : 'Amount pending'}
            </p>
          </div>
        )}
        {prompted ? (
          <p className="text-sm text-amber-200/90">
            Check your phone and enter the PIN. This page updates when the system verifies payment.
          </p>
        ) : (
          <form className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5" onSubmit={pay}>
            <FormField label="M-Pesa number">
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0712 000 000" required />
            </FormField>
            <Button type="submit" loading={busy}>Pay now</Button>
          </form>
        )}
      </div>
    </div>
  )
}
