import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Button from '../../components/ui/Button'
import { ErrorState, LoadingState } from '../../components/ui/States'
import BusinessDocumentTemplate from '../../components/receipts/BusinessDocumentTemplate'
import { paymentsApi } from '../../lib/api'

function documentNumber(receipt, type) {
  const number = receipt.receipt_number || String(receipt.payment_id).slice(0, 12).toUpperCase()
  if (type === 'receipt') return number
  if (receipt.reference_type === 'appointment') return `INV-${appointmentReference(receipt.reference_id)}`
  if (receipt.reference_type === 'order') return `INV-${String(receipt.reference_id || '').replace(/-/g, '').slice(0, 8).toUpperCase()}`
  if (/^INV/i.test(number)) return number
  return /^RCPT/i.test(number) ? number.replace(/^RCPT/i, 'INV') : `INV-${number}`
}

function appointmentReference(id) {
  const shortId = String(id || '').replace(/-/g, '').slice(0, 6).toUpperCase()
  return shortId ? `RB-${shortId}` : '—'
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

  if (loading) return <LoadingState label="Preparing payment document…" />
  if (error || !receipt) return <div className="space-y-4"><Button variant="ghost" onClick={() => navigate('/app/payments')}>Back to payments</Button><ErrorState message={error || 'Payment document unavailable'} /></div>

  const total = Number(receipt.invoice_total ?? receipt.amount)
  const paid = Number((type === 'invoice' ? receipt.invoice_paid : receipt.amount) ?? 0)
  const address = [receipt.branch_address, receipt.branch_town].filter(Boolean).join(', ')
  const appointment = receipt.reference_type === 'appointment' ? {
    type: receipt.appointment_type,
    reference: appointmentReference(receipt.reference_id),
    date: receipt.appointment_date,
    time: receipt.appointment_time,
    duration: receipt.appointment_duration,
    staff: receipt.appointment_staff,
  } : null
  const lines = Array.isArray(receipt.line_items) && receipt.line_items.length
    ? receipt.line_items
    : [{ description: receipt.item_description || 'Payment', quantity: 1, rate: receipt.amount, amount: receipt.amount }]
  const document = {
    title: type,
    number: documentNumber(receipt, type),
    issuedAt: type === 'invoice' ? receipt.created_at : receipt.receipt_issued_at || receipt.confirmed_at,
    currency: receipt.currency,
    brand: {
      name: receipt.business_name,
      logoPath: receipt.logo_path,
      primaryColor: receipt.primary_color,
      secondaryColor: receipt.secondary_color,
      branchName: receipt.branch_name,
      address,
      phone: receipt.shop_phone,
      email: receipt.shop_email,
    },
    customer: { name: receipt.customer_name, phone: receipt.customer_phone },
    appointment,
    lines,
    paymentMethod: receipt.payment_method,
    transactionId: receipt.gateway_ref || String(receipt.reference_id || '').slice(0, 16).toUpperCase(),
    subtotal: receipt.subtotal ?? total,
    discount: receipt.discount_amount ?? 0,
    tax: receipt.tax_amount ?? 0,
    taxRate: 0,
    total,
    paid,
    balance: Math.max(0, total - paid),
    showPaid: type === 'invoice',
    showAmountPaid: type === 'receipt',
    showSignature: true,
  }

  function selectType(nextType) {
    const next = new URLSearchParams(searchParams)
    if (nextType === 'receipt') next.delete('type')
    else next.set('type', nextType)
    setSearchParams(next, { replace: true })
  }

  return <BusinessDocumentTemplate
    document={document}
    type={type}
    switchable
    onTypeChange={selectType}
    onBack={() => navigate('/app/payments')}
    backLabel="Back to payments"
  />
}
