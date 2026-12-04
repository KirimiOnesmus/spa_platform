import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { RiArrowLeftLine, RiQrCodeLine, RiPrinterLine } from 'react-icons/ri'
import Button from '../../components/ui/Button'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { paymentsApi } from '../../lib/api'

const PAYMENT_METHODS = {
  mpesa: 'M-Pesa',
  kcb: 'KCB Bank',
  equity: 'Equity Bank',
  im_bank: 'I&M Bank',
  cash: 'Cash',
}

const APPOINTMENT_TYPES = { walk_in: 'Walk-in', online: 'Online', phone: 'Phone' }

function formatMoney(amount, currency = 'KES') {
  const value = Number(amount ?? 0)
  try {
    return new Intl.NumberFormat('en-KE', { style: 'currency', currency, maximumFractionDigits: 2 }).format(value)
  } catch {
    return `${currency} ${value.toLocaleString('en-KE', { maximumFractionDigits: 2 })}`
  }
}

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' })
}

function safeColor(value, fallback) {
  return /^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(value || '') ? value : fallback
}

function documentNumber(receipt, type) {
  const number = receipt.receipt_number || String(receipt.payment_id).slice(0, 12).toUpperCase()
  if (type === 'receipt') return number
  if (/^INV/i.test(number)) return number
  return /^RCPT/i.test(number) ? number.replace(/^RCPT/i, 'INV') : `INV-${number}`
}

function tintColor(color) {
  const full = color.length === 4 ? `#${color.slice(1).split('').map((part) => part + part).join('')}` : color
  return `${full}20`
}

export default function PaymentReceiptPage() {
  const { paymentId } = useParams()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [receipt, setReceipt] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const type = searchParams.get('type') === 'invoice' ? 'invoice' : 'receipt'

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    paymentsApi.receipt(paymentId)
      .then((result) => { if (active) setReceipt(result?.data ?? result) })
      .catch((err) => { if (active) setError(err?.message || 'Could not load this payment document') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [paymentId])

  const colors = useMemo(() => ({
    primary: safeColor(receipt?.primary_color, '#76594a'),
    secondary: safeColor(receipt?.secondary_color, '#c4a58f'),
  }), [receipt?.primary_color, receipt?.secondary_color])

  if (loading) return <LoadingState label="Preparing payment document…" />
  if (error || !receipt) return <div className="space-y-4"><Button variant="ghost" icon={RiArrowLeftLine} onClick={() => navigate('/app/payments')}>Back to payments</Button><ErrorState message={error || 'Payment document unavailable'} /></div>

  const lines = Array.isArray(receipt.line_items) && receipt.line_items.length
    ? receipt.line_items
    : [{ description: receipt.item_description || 'Payment', quantity: 1, rate: receipt.amount, amount: receipt.amount }]
  const invoiceTotal = Number(receipt.invoice_total ?? receipt.amount)
  const subtotal = Number(receipt.subtotal ?? invoiceTotal)
  const paid = Number(receipt.amount ?? 0)
  const balance = Math.max(0, invoiceTotal - paid)
  const isInvoice = type === 'invoice'
  const issuedLabel = isInvoice ? 'Invoice date' : 'Payment date'
  const address = [receipt.branch_address, receipt.branch_town].filter(Boolean).join(', ')
  const paymentMethod = PAYMENT_METHODS[receipt.payment_method] || String(receipt.payment_method || '—').replace(/_/g, ' ')

  function selectType(nextType) {
    const next = new URLSearchParams(searchParams)
    if (nextType === 'receipt') next.delete('type')
    else next.set('type', nextType)
    setSearchParams(next, { replace: true })
  }

  return (
    <div className="space-y-5 pb-8">
      <style>{`@media print { @page { size: A4; margin: 12mm; } body * { visibility: hidden !important; } #payment-document, #payment-document * { visibility: visible !important; } #payment-document { position: absolute; inset: 0 auto auto 0; width: 100%; max-width: none; margin: 0; padding: 0; border: 0; border-radius: 0; box-shadow: none; } .document-toolbar { display: none !important; } }`}</style>
      <div className="document-toolbar flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" icon={RiArrowLeftLine} onClick={() => navigate('/app/payments')}>Back to payments</Button>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-700 bg-slate-900 p-1" aria-label="Document type">
            {['receipt', 'invoice'].map((item) => (
              <button key={item} type="button" onClick={() => selectType(item)} aria-pressed={type === item}
                className={`rounded-md px-3 py-1.5 text-sm capitalize transition-colors ${type === item ? 'bg-white text-slate-900' : 'text-slate-300 hover:bg-slate-800'}`}>
                {item}
              </button>
            ))}
          </div>
          <Button icon={RiPrinterLine} onClick={() => window.print()}>Print {type}</Button>
        </div>
      </div>

      <article id="payment-document" style={{ '--receipt-primary': colors.primary, '--receipt-secondary': colors.secondary }}
        className="mx-auto w-full max-w-3xl overflow-hidden rounded-xl border border-[#e8ded5] bg-[#fffefa] text-[#29231f] shadow-sm print:max-w-none print:border-0 print:shadow-none">
        <header className="border-b border-[#e9dfd6] px-6 py-8 text-center sm:px-10">
          {receipt.logo_path && <img src={receipt.logo_path} alt={`${receipt.business_name || 'Shop'} logo`} className="mx-auto mb-4 max-h-20 max-w-40 object-contain" />}
          <h1 className="font-display text-3xl font-semibold tracking-wide" style={{ color: colors.primary }}>{receipt.business_name || 'Beauty & Wellness'}</h1>
          {receipt.branch_name && <p className="mt-1 text-sm font-medium text-[#62574f]">{receipt.branch_name}</p>}
          {address && <p className="mt-1 text-sm text-[#756a62]">{address}</p>}
          <div className="mt-1 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-[#756a62]">
            {receipt.shop_phone && <span>{receipt.shop_phone}</span>}
            {receipt.shop_email && <span>{receipt.shop_email}</span>}
          </div>
        </header>

        <div className="px-6 py-6 sm:px-10">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#ddd0c5] pb-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em]" style={{ color: colors.primary }}>Payment document</p>
              <h2 className="mt-1 font-display text-3xl font-semibold uppercase">{type}</h2>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-xs uppercase tracking-wide text-[#756a62]">{isInvoice ? 'Invoice' : 'Receipt'} no.</p>
              <p className="mt-1 break-all font-mono text-sm font-semibold">{documentNumber(receipt, type)}</p>
            </div>
          </div>

          <section className="my-5 grid gap-4 rounded-lg px-4 py-4 sm:grid-cols-2" style={{ backgroundColor: tintColor(colors.secondary) }}>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: colors.primary }}>Billed to</p>
              <p className="mt-1 font-semibold">{receipt.customer_name || 'Walk-in customer'}</p>
              {receipt.customer_phone && <p className="mt-0.5 text-sm text-[#6b6058]">{receipt.customer_phone}</p>}
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
              <DocumentField label={issuedLabel} value={formatDate(isInvoice ? receipt.created_at : receipt.receipt_issued_at || receipt.confirmed_at)} />
              <DocumentField label="Payment method" value={paymentMethod} />
              {receipt.reference_type === 'appointment' && <DocumentField label="Appointment" value={APPOINTMENT_TYPES[receipt.appointment_type] || 'Appointment'} />}
              <DocumentField label="Purpose" value={String(receipt.payment_purpose || 'full').replace(/_/g, ' ')} />
            </dl>
          </section>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[440px] text-left text-sm">
              <thead><tr className="border-b-2 text-[11px] uppercase tracking-wider" style={{ borderColor: colors.primary, color: colors.primary }}>
                <th className="py-2 pr-3">Description</th><th className="px-2 py-2 text-right">Qty</th><th className="px-2 py-2 text-right">Rate</th><th className="py-2 pl-2 text-right">Amount</th>
              </tr></thead>
              <tbody>{lines.map((line, index) => (
                <tr key={`${line.description}-${index}`} className="border-b border-[#eee6df]">
                  <td className="py-3 pr-3 font-medium">{line.description || 'Item'}</td>
                  <td className="px-2 py-3 text-right">{line.quantity ?? 1}</td>
                  <td className="px-2 py-3 text-right">{formatMoney(line.rate ?? line.amount, receipt.currency)}</td>
                  <td className="py-3 pl-2 text-right font-medium">{formatMoney(line.amount ?? line.rate, receipt.currency)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>

          <div className="mt-5 flex flex-col-reverse gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-xs rounded-xl px-4 py-3 text-sm" style={{ backgroundColor: tintColor(colors.secondary) }}>
              <p className="font-semibold" style={{ color: colors.primary }}>Payment details</p>
              <p className="mt-2 text-xs text-[#62574f]">Method: {paymentMethod}</p>
              <p className="mt-1 break-all text-xs text-[#62574f]">Transaction: {receipt.gateway_ref || String(receipt.reference_id || '').slice(0, 16).toUpperCase() || '—'}</p>
              <p className="mt-3 text-xs text-[#756a62]">Thank you for choosing {receipt.business_name || 'us'}.</p>
            </div>
            <dl className="w-full space-y-2 text-sm sm:max-w-xs">
              <TotalRow label="Subtotal" value={formatMoney(subtotal, receipt.currency)} />
              <TotalRow label="Tax" value={formatMoney(receipt.tax_amount || 0, receipt.currency)} />
              <div className="my-2 border-t border-dashed border-[#cdbeb2]" />
              <TotalRow label={isInvoice ? 'Invoice total' : 'Total'} value={formatMoney(invoiceTotal, receipt.currency)} strong color={colors.primary} />
              {isInvoice && <>
                <TotalRow label="Paid" value={formatMoney(paid, receipt.currency)} />
                <TotalRow label="Balance due" value={formatMoney(balance, receipt.currency)} strong />
              </>}
              {!isInvoice && <TotalRow label="Amount paid" value={formatMoney(paid, receipt.currency)} strong color={colors.primary} />}
            </dl>
          </div>

          <div className="mt-7 flex flex-wrap items-center justify-between gap-5 border-t border-[#e9dfd6] pt-5">
            <div className="flex items-center gap-3 text-[#8a7b70]">
              <div className="flex h-14 w-14 items-center justify-center rounded-md border border-dashed border-[#b9a99d] bg-white">
                <RiQrCodeLine size={28} aria-hidden="true" />
              </div>
              <div><p className="text-xs font-semibold uppercase tracking-wide">KRA eTIMS QR</p><p className="mt-0.5 text-[11px]">Placeholder · not active</p></div>
            </div>
            <p className="text-xs text-[#8a7b70]">{isInvoice ? 'Invoice' : 'Receipt'} generated by {receipt.business_name || 'the shop'}.</p>
          </div>
        </div>
      </article>
    </div>
  )
}

function DocumentField({ label, value }) {
  return <div className="min-w-0"><dt className="text-[10px] uppercase tracking-wide text-[#887c73]">{label}</dt><dd className="mt-0.5 break-words text-xs font-semibold capitalize text-[#403832]">{value || '—'}</dd></div>
}

function TotalRow({ label, value, strong = false, color }) {
  return <div className={`flex items-center justify-between gap-4 ${strong ? 'font-semibold' : 'text-[#62574f]'}`}><dt>{label}</dt><dd className={strong ? 'text-base' : ''} style={color ? { color } : undefined}>{value}</dd></div>
}
