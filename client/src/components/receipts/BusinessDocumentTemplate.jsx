import { RiQrCodeLine, RiPrinterLine } from 'react-icons/ri'
import Button from '../ui/Button'

const PAYMENT_METHODS = { mpesa: 'M-Pesa', kcb: 'KCB Bank', equity: 'Equity Bank', im_bank: 'I&M Bank', cash: 'Cash' }
const APPOINTMENT_TYPES = { walk_in: 'Walk-in', online: 'Online', phone: 'Phone' }

function formatMoney(amount, currency = 'KES') {
  const value = Number(amount ?? 0)
  try { return new Intl.NumberFormat('en-KE', { style: 'currency', currency, maximumFractionDigits: 2 }).format(value) }
  catch { return `${currency} ${value.toLocaleString('en-KE', { maximumFractionDigits: 2 })}` }
}

function formatDate(value, options = { dateStyle: 'medium' }) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('en-KE', options)
}

function formatAppointmentTime(value) {
  if (!value) return '—'
  const [hours, minutes] = String(value).slice(0, 5).split(':').map(Number)
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return String(value)
  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString('en-KE', { hour: 'numeric', minute: '2-digit' })
}

function safeColor(value, fallback) {
  return /^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(value || '') ? value : fallback
}

function tintColor(color) {
  const full = color.length === 4 ? `#${color.slice(1).split('').map((part) => part + part).join('')}` : color
  return `${full}20`
}

export default function BusinessDocumentTemplate({
  document,
  type = 'receipt',
  onTypeChange,
  onBack,
  backLabel = 'Back',
  onPrint,
  switchable = false,
}) {
  const primary = safeColor(document.brand?.primaryColor, '#76594a')
  const secondary = safeColor(document.brand?.secondaryColor, '#c4a58f')
  const lines = document.lines?.length ? document.lines : [{ description: document.description || 'Payment', quantity: 1, rate: document.total, amount: document.total }]
  const appointment = document.appointment
  const isInvoice = type === 'invoice'
  const paid = Number(document.paid ?? 0)
  const total = Number(document.total ?? 0)
  const balance = Math.max(0, Number(document.balance ?? total - paid))
  const paymentMethod = PAYMENT_METHODS[document.paymentMethod] || String(document.paymentMethod || '—').replace(/_/g, ' ')
  const appointmentType = APPOINTMENT_TYPES[appointment?.type] || appointment?.type || 'Appointment'

  return (
    <div className="space-y-5 pb-8">
      <style>{`@media print { @page { size: A4; margin: 12mm; } body * { visibility: hidden !important; } #business-document-print, #business-document-print * { visibility: visible !important; } #business-document-print { position: absolute; inset: 0 auto auto 0; width: 100%; max-width: none; margin: 0; padding: 0; border: 0; box-shadow: none; } .business-document-toolbar { display: none !important; } }`}</style>
      <div className="business-document-toolbar flex flex-wrap items-center justify-between gap-3">
        {onBack ? <Button variant="ghost" onClick={onBack}>{backLabel}</Button> : <span />}
        <div className="flex items-center gap-2">
          {switchable && <div className="inline-flex rounded-lg border border-slate-700 bg-slate-900 p-1" aria-label="Document type">
            {['receipt', 'invoice'].map((item) => (
              <button key={item} type="button" onClick={() => onTypeChange?.(item)} aria-pressed={type === item}
                className={`rounded-md px-3 py-1.5 text-sm capitalize transition-colors ${type === item ? 'bg-white text-slate-900' : 'text-slate-300 hover:bg-slate-800'}`}>
                {item}
              </button>
            ))}
          </div>}
          <Button icon={RiPrinterLine} onClick={onPrint || (() => window.print())}>Print {type}</Button>
        </div>
      </div>

      <article id="business-document-print" className="mx-auto w-full max-w-2xl overflow-hidden border border-[#e8ded5] bg-[#fffefa] text-[#29231f] shadow-sm print:max-w-none print:border-0 print:shadow-none">
        <header className="px-7 pt-8 text-center sm:px-10">
          {document.brand?.logoPath && <img src={document.brand.logoPath} alt={`${document.brand.name || 'Shop'} logo`} className="mx-auto mb-3 max-h-16 max-w-36 object-contain" />}
          <h1 className="font-display text-3xl font-semibold leading-tight tracking-wide" style={{ color: primary }}>{document.brand?.name || 'Beauty & Wellness'}</h1>
          {document.brand?.branchName && <p className="mt-1 text-sm font-medium text-[#62574f]">{document.brand.branchName}</p>}
          {document.brand?.address && <p className="mt-1 text-xs text-[#756a62]">{document.brand.address}</p>}
          <div className="mt-1 flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-[#756a62]">
            {document.brand?.phone && <span>{document.brand.phone}</span>}
            {document.brand?.email && <span>{document.brand.email}</span>}
          </div>
          <div className="mt-5 border-t border-[#b9aaa0]" />
          <h2 className="py-3 font-display text-3xl font-bold uppercase tracking-wide" style={{ color: primary }}>{document.title || type}</h2>
        </header>

        <div className="px-7 pb-6 sm:px-10">
          <section className="grid gap-x-5 gap-y-4 rounded-sm px-4 py-4 sm:grid-cols-[1.2fr_0.8fr]" style={{ backgroundColor: tintColor(secondary) }}>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: primary }}>Billed to</p>
              <p className="mt-1 text-sm font-semibold uppercase">{document.customer?.name || 'Walk-in customer'}</p>
              {document.customer?.phone && <p className="mt-1 text-xs text-[#6b6058]">{document.customer.phone}</p>}
              {document.customer?.address && <p className="mt-1 text-xs text-[#6b6058]">{document.customer.address}</p>}
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-1 sm:justify-self-end sm:text-right">
              <DocumentField label={`${isInvoice ? 'Invoice' : 'Receipt'} no.`} value={document.number} />
              <DocumentField label={isInvoice ? 'Invoice date' : 'Payment date'} value={formatDate(document.issuedAt, { dateStyle: 'medium', timeStyle: 'short' })} />
              {appointment && <DocumentField label="Appointment type" value={appointmentType} />}
              {document.referenceLabel && <DocumentField label={document.referenceLabel} value={document.reference} />}
            </dl>
          </section>

          <div className="mt-5">
            <table className="w-full table-fixed text-left text-xs sm:text-sm">
              <colgroup><col className="w-[48%]" /><col className="w-[12%]" /><col className="w-[20%]" /><col className="w-[20%]" /></colgroup>
              <thead><tr className="border-b border-[#9f9288] text-[10px] font-bold uppercase tracking-wide" style={{ color: primary }}>
                <th className="py-2 pr-2">Description</th><th className="px-1 py-2 text-right">Qty</th><th className="px-1 py-2 text-right">Rate</th><th className="py-2 pl-1 text-right">Amount</th>
              </tr></thead>
              <tbody>{lines.map((line, index) => (
                <tr key={`${line.description}-${index}`} className="border-b border-[#d9d0c8]">
                  <td className="break-words py-2.5 pr-2">{line.description || 'Item'}</td>
                  <td className="px-1 py-2.5 text-right">{line.quantity ?? 1}</td>
                  <td className="px-1 py-2.5 text-right">{formatMoney(line.rate ?? line.amount, document.currency)}</td>
                  <td className="py-2.5 pl-1 text-right">{formatMoney(line.amount ?? line.rate, document.currency)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>

          <div className="mt-5 grid gap-5 sm:grid-cols-[1fr_0.9fr] sm:items-start">
            <section className="rounded-[1.2rem] px-4 py-4" style={{ backgroundColor: tintColor(secondary) }}>
              {document.paymentMethod && <><p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: primary }}>Payment method</p><p className="mt-1 text-xs font-medium uppercase">{paymentMethod}</p></>}
              {document.transactionId && <><p className="mt-3 text-[10px] font-bold uppercase tracking-wider" style={{ color: primary }}>Transaction ID</p><p className="mt-1 break-all text-xs">{document.transactionId}</p></>}
              {appointment && <div className="mt-3 space-y-1 border-t border-[#bba99b] pt-3 text-xs text-[#62574f]">
                <p className="font-semibold">Appointment {appointment.reference}</p>
                <p>{formatDate(appointment.date)} · {formatAppointmentTime(appointment.time)}</p>
                <p>{appointment.duration ? `${appointment.duration} minutes` : 'Duration not specified'}{appointment.staff ? ` · ${appointment.staff}` : ''}</p>
              </div>}
              {document.note && <p className="mt-4 text-xs leading-relaxed text-[#62574f]">{document.note}</p>}
              {!document.note && document.brand?.name && <p className="mt-4 text-xs leading-relaxed text-[#62574f]">Thank you for choosing {document.brand.name}. We appreciate your visit and look forward to seeing you again.</p>}
            </section>

            <div>
              <dl className="space-y-2 px-1 text-xs sm:text-sm">
                <TotalRow label="Subtotal" value={formatMoney(document.subtotal ?? total, document.currency)} />
                {Number(document.discount || 0) > 0 && <TotalRow label="Discount" value={`−${formatMoney(document.discount, document.currency)}`} />}
                <TotalRow label={`Tax (${document.taxRate ?? 0}%)`} value={formatMoney(document.tax ?? 0, document.currency)} />
                <div className="border-t border-[#a99a8f]" />
                <TotalRow label={isInvoice ? 'Invoice total' : 'Total'} value={formatMoney(total, document.currency)} strong color={primary} />
                {document.showPaid && <>
                  <TotalRow label="Paid" value={formatMoney(paid, document.currency)} />
                  <TotalRow label="Balance due" value={formatMoney(balance, document.currency)} strong />
                </>}
                {document.showAmountPaid && <TotalRow label="Amount paid" value={formatMoney(paid, document.currency)} strong color={primary} />}
              </dl>
              {document.showSignature && <><div className="mx-auto mt-5 w-4/5 border-b border-[#85776d]" /><p className="mt-1 text-center text-[10px] font-semibold uppercase tracking-wider text-[#62574f]">Authorized signature</p></>}
            </div>
          </div>

          <footer className="mt-5 flex flex-col items-center gap-2 border-t border-[#cbbfb5] pt-4 text-center">
            {document.showEtims !== false && <div className="flex items-center gap-2 text-[#756a62]">
              <div className="flex h-9 w-9 items-center justify-center rounded border border-dashed border-[#b9a99d] bg-white"><RiQrCodeLine size={22} aria-hidden="true" /></div>
              <div className="text-left"><p className="text-[10px] font-semibold uppercase tracking-wide">KRA eTIMS QR code</p><p className="text-[9px]">Placeholder - not active</p></div>
            </div>}
            <p className="text-[10px] text-[#756a62]">{[document.brand?.phone, document.brand?.email].filter(Boolean).join('  |  ')}</p>
          </footer>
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
