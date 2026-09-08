import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import Button from '../../components/ui/Button'
import { FormField, Input } from '../../components/ui/FormField'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, publicApi } from '../../lib/api'
import { publicLinkError, sanitizePublicToken } from '../../lib/publicToken'

function formatClock(value) {
  const raw = String(value || '')
  return raw.length >= 5 ? raw.slice(0, 5) : raw
}

function formatWhen(date, time) {
  if (!date && !time) return 'Time to be confirmed'
  try {
    if (date) {
      const label = new Intl.DateTimeFormat('en-KE', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Africa/Nairobi',
      }).format(new Date(`${date}T00:00:00+03:00`))
      return formatClock(time) ? `${label} · ${formatClock(time)}` : label
    }
  } catch {
    // fall through
  }
  return [date, formatClock(time)].filter(Boolean).join(' · ')
}

function initials(name) {
  return String(name || 'Salon')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'S'
}

function Row({ label, value }) {
  if (!value) return null
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="text-xs font-semibold uppercase tracking-widest text-slate-500">{label}</dt>
      <dd className="text-right text-sm font-medium text-slate-200">{value}</dd>
    </div>
  )
}

export default function CheckoutPage() {
  const { token: rawToken } = useParams()
  const token = useMemo(() => sanitizePublicToken(rawToken), [rawToken])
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
          setError(null)
        }
      } catch (err) {
        if (!cancelled) setError(publicLinkError(err, 'This checkout link is invalid or has expired'))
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
      setError(err instanceof ApiError ? publicLinkError(err, 'Could not start payment on this page') : 'Could not start payment on this page')
    } finally {
      setBusy(false)
    }
  }

  const salon = payload?.salonName || 'the salon'
  const primary = payload?.primaryColor || '#4c1d95'
  const secondary = payload?.secondaryColor || '#c9a227'
  const amount = payload?.amount != null ? `KES ${Number(payload.amount).toLocaleString()}` : null
  const purpose = String(payload?.purpose || '').toLowerCase() === 'deposit' ? 'Deposit' : 'Amount due'

  if (!payload && !error) {
    return (
      <div className="min-h-screen bg-slate-950">
        <LoadingState label="Opening your payment page…" />
      </div>
    )
  }

  return (
    <div
      className="min-h-screen px-4 py-8 sm:py-12"
      style={{ background: `linear-gradient(165deg, ${primary}18 0%, var(--color-slate-950, #f7f1ea) 42%, var(--color-slate-950, #f7f1ea) 100%)` }}
    >
      <div className="mx-auto w-full max-w-md overflow-hidden rounded-[1.75rem] border border-slate-800 bg-slate-900 shadow-xl">
        <header className="px-6 py-5" style={{ background: primary, color: secondary }}>
          <div className="flex items-center gap-3">
            {payload?.logoPath ? (
              <img src={payload.logoPath} alt="" className="h-11 w-11 rounded-full object-cover bg-white/10" />
            ) : (
              <div className="grid h-11 w-11 place-items-center rounded-full text-sm font-bold" style={{ background: 'rgba(255,255,255,0.12)', color: secondary }}>
                {initials(salon)}
              </div>
            )}
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] opacity-80">Secure checkout</p>
              <p className="font-semibold leading-tight">{salon}</p>
            </div>
          </div>
        </header>

        <div className="space-y-5 p-6">
          {verified ? (
            <div className="space-y-2 text-center">
              <p className="text-2xl font-bold text-white">Payment received</p>
              <p className="text-sm text-slate-400">
                {salon} will treat this as booked only after the system verifies the payment.
              </p>
            </div>
          ) : (
            <>
              <div>
                <h1 className="text-2xl font-bold text-white">Complete your payment</h1>
                <p className="mt-1 text-sm text-slate-400">
                  This is a hold, not a confirmed booking. Pay with M-Pesa on this page — not in chat.
                </p>
              </div>

              {error && <ErrorState message={error} />}

              {payload && (
                <dl className="divide-y divide-slate-800 rounded-2xl border border-slate-800 bg-slate-950/40 px-4">
                  <Row label="Service" value={payload.serviceName} />
                  <Row label="Branch" value={payload.branchName} />
                  <Row label="Stylist" value={payload.staffName} />
                  <Row label="When" value={formatWhen(payload.scheduledDate, payload.scheduledTime)} />
                  <div className="flex items-start justify-between gap-4 py-3">
                    <dt className="text-xs font-semibold uppercase tracking-widest text-slate-500">{purpose}</dt>
                    <dd className="text-right text-lg font-bold text-white">{amount || 'Pending'}</dd>
                  </div>
                </dl>
              )}

              {payload && prompted && (
                <div className="rounded-2xl border border-amber-500/20 bg-amber-500/10 px-4 py-3 text-sm text-amber-200/90">
                  Check your phone and enter your M-Pesa PIN. This page updates when payment is verified.
                </div>
              )}

              {payload && !prompted && (
                <form className="space-y-4" onSubmit={pay}>
                  <FormField
                    label="M-Pesa number"
                    hint="Use the Safaricom number that will receive the payment prompt."
                  >
                    <Input
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0712 000 000"
                      inputMode="tel"
                      autoComplete="tel"
                      required
                    />
                  </FormField>
                  <Button type="submit" loading={busy} className="w-full">
                    {amount ? `Pay ${amount}` : 'Pay now'}
                  </Button>
                </form>
              )}

              {!payload && (
                <p className="text-sm text-slate-400">
                  Ask the salon chat for a new payment link if this one has expired.
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
