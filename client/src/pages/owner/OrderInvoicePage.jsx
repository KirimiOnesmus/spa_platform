import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ErrorState, LoadingState } from '../../components/ui/States'
import BusinessDocumentTemplate from '../../components/receipts/BusinessDocumentTemplate'
import { ordersApi, tenantsApi } from '../../lib/api'

function invoiceNumber(order) {
  return `INV-${String(order.order_id).replace(/-/g, '').slice(0, 8).toUpperCase()}`
}

export default function OrderInvoicePage() {
  const { orderId } = useParams()
  const navigate = useNavigate()
  const [order, setOrder] = useState(null)
  const [tenant, setTenant] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    setLoading(true)
    Promise.all([ordersApi.get(orderId), tenantsApi.me()])
      .then(([orderData, tenantData]) => {
        if (!active) return
        setOrder(orderData)
        setTenant(tenantData?.tenant ?? tenantData)
      })
      .catch((err) => { if (active) setError(err?.message || 'Could not load this order invoice') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [orderId])

  if (loading) return <LoadingState label="Preparing order invoice…" />
  if (error || !order) return <div className="space-y-4"><button type="button" className="text-sm text-slate-300 hover:text-white" onClick={() => navigate(`/app/orders/${orderId}`)}>Back to order</button><ErrorState message={error || 'Order invoice unavailable'} /></div>

  const total = Number(order.total_amount || 0)
  const paid = Number(order.amount_paid || 0)
  const lines = Array.isArray(order.items) ? order.items.map((item) => ({
    description: item.product_name,
    quantity: item.quantity,
    rate: item.unit_price,
    amount: item.total_price,
  })) : []
  const document = {
    title: 'Invoice',
    number: invoiceNumber(order),
    issuedAt: order.created_at,
    currency: 'KES',
    brand: {
      name: tenant?.name,
      logoPath: tenant?.logo_path,
      primaryColor: tenant?.primary_color,
      secondaryColor: tenant?.secondary_color,
      branchName: order.branch_name,
      address: [order.branch_address, order.branch_town].filter(Boolean).join(', '),
      phone: order.branch_phone,
      email: order.branch_email,
    },
    customer: { name: order.customer_name, phone: order.customer_phone },
    referenceLabel: 'Order type',
    reference: String(order.order_type || 'retail').replace(/_/g, ' '),
    lines,
    subtotal: order.subtotal,
    discount: order.discount_amount,
    tax: 0,
    taxRate: 0,
    total,
    paid,
    balance: Math.max(0, total - paid),
    showPaid: true,
    showSignature: true,
    note: order.notes || undefined,
  }

  return <BusinessDocumentTemplate document={document} type="invoice" onBack={() => navigate(`/app/orders/${orderId}`)} backLabel="Back to order" />
}
