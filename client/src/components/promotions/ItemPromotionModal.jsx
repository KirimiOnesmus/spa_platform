import { useMemo, useState } from 'react'
import { FormField, Input, Textarea } from '../ui/FormField'
import Button from '../ui/Button'
import Modal from '../ui/Modal'
import { promotionsApi } from '../../lib/api'
import { ApiError } from '../../lib/api'

const formatMoney = (amount) => `KES ${Number(amount || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export default function ItemPromotionModal({ item, itemType, onClose, onSaved }) {
  const today = new Date().toISOString().slice(0, 10)
  const [form, setForm] = useState({ name: `${item.name} promotion`, description: '', discountValue: 10, validFrom: today, validTo: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10) })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const price = Number(itemType === 'service' ? item.base_price : item.unit_price) || 0
  const calculation = useMemo(() => {
    const discount = Math.min(price, price * Math.min(100, Math.max(0, Number(form.discountValue) || 0)) / 100)
    return { discount, final: Math.max(0, price - discount) }
  }, [price, form.discountValue])

  async function save(event) {
    event.preventDefault(); setBusy(true); setError('')
    try {
      await promotionsApi.create({
        name: form.name.trim(), description: form.description.trim() || undefined,
        discountType: 'percentage', discountValue: Number(form.discountValue),
        appliesTo: itemType === 'service' ? 'services' : 'products',
        serviceIds: itemType === 'service' ? [item.service_id] : undefined,
        productIds: itemType === 'product' ? [item.product_id] : undefined,
        validFrom: `${form.validFrom}T00:00:00.000Z`, validTo: `${form.validTo}T23:59:59.000Z`,
      })
      onSaved?.(); onClose()
    } catch (err) { setError(err instanceof ApiError ? err.message : 'Could not create promotion') }
    finally { setBusy(false) }
  }

  return <Modal title="Create promotion" eyebrow={itemType === 'service' ? 'Service offer' : 'Product offer'} onClose={onClose}>
    <form className="space-y-4" onSubmit={save}>
      {error && <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">{error}</p>}
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3"><p className="text-sm font-medium text-white">{item.name}</p><p className="text-xs text-slate-400">Current price · {formatMoney(price)}</p></div>
      <FormField label="Promotion name" required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></FormField>
      <FormField label="Discount percentage" required><Input type="number" min="0.01" max="100" step="0.01" value={form.discountValue} onChange={(e) => setForm({ ...form, discountValue: e.target.value })} required /></FormField>
      <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-900/70 p-3 text-center"><div><p className="text-[11px] text-slate-500">Previous</p><p className="text-sm text-slate-300">{formatMoney(price)}</p></div><div><p className="text-[11px] text-slate-500">Discount</p><p className="text-sm text-rose-300">−{formatMoney(calculation.discount)}</p></div><div><p className="text-[11px] text-slate-500">New price</p><p className="text-sm font-semibold text-emerald-300">{formatMoney(calculation.final)}</p></div></div>
      <div className="grid grid-cols-2 gap-3"><FormField label="Starts"><Input type="date" value={form.validFrom} onChange={(e) => setForm({ ...form, validFrom: e.target.value })} required /></FormField><FormField label="Ends"><Input type="date" value={form.validTo} onChange={(e) => setForm({ ...form, validTo: e.target.value })} required /></FormField></div>
      <FormField label="Description"><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></FormField>
      <p className="text-xs text-slate-500">The promotion is created active for the selected item. Adjust its dates or deactivate it in Promotions.</p>
      <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" loading={busy}>Create promotion</Button></div>
    </form>
  </Modal>
}
