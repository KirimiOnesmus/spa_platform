import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RiArrowLeftLine, RiPercentLine } from 'react-icons/ri'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import { FormField, Input, Select, Textarea } from '../../components/ui/FormField'
import { ErrorState } from '../../components/ui/States'
import { ApiError, promotionsApi } from '../../lib/api'

export default function PromotionFormPage() {
  const navigate = useNavigate()
  const [form, setForm] = useState({
    name: '', description: '', promoCode: '', discountType: 'percentage', discountValue: 10,
    validFrom: new Date().toISOString().slice(0, 10),
    validTo: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10), appliesTo: 'all',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save(event) {
    event.preventDefault(); setBusy(true); setError('')
    try {
      await promotionsApi.create({
        ...form, discountValue: Number(form.discountValue),
        validFrom: `${form.validFrom}T00:00:00.000Z`, validTo: `${form.validTo}T23:59:59.000Z`,
        promoCode: form.promoCode || undefined,
      })
      navigate('/app/promotions')
    } catch (err) { setError(err instanceof ApiError ? err.message : 'Could not save promotion') }
    finally { setBusy(false) }
  }

  return <div className="mx-auto max-w-4xl space-y-4">
    <Button variant="ghost" icon={RiArrowLeftLine} onClick={() => navigate('/app/promotions')}>Back to promotions</Button>
    <PageHeader title="Add promotion" lede="Set the offer, eligible catalogue, and dates." />
    {error && <ErrorState message={error} />}
    <form className="dashboard-card space-y-5 p-5" onSubmit={save}>
      <div className="grid gap-4 md:grid-cols-2"><FormField label="Name" required><Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required /></FormField><FormField label="Promo code"><Input value={form.promoCode} onChange={(event) => setForm({ ...form, promoCode: event.target.value.toUpperCase() })} /></FormField></div>
      <div className="grid gap-4 md:grid-cols-3"><FormField label="Discount type"><Select value={form.discountType} onChange={(event) => setForm({ ...form, discountType: event.target.value })}><option value="percentage">Percentage</option><option value="fixed">Fixed amount</option></Select></FormField><FormField label="Discount value" required><Input type="number" min="0" max={form.discountType === 'percentage' ? 100 : undefined} step="0.01" value={form.discountValue} onChange={(event) => setForm({ ...form, discountValue: event.target.value })} required /></FormField><FormField label="Applies to"><Select value={form.appliesTo} onChange={(event) => setForm({ ...form, appliesTo: event.target.value })}><option value="all">All eligible items</option><option value="services">Services</option><option value="products">Products</option></Select></FormField></div>
      <div className="grid gap-4 md:grid-cols-2"><FormField label="Starts" required><Input type="date" value={form.validFrom} onChange={(event) => setForm({ ...form, validFrom: event.target.value })} required /></FormField><FormField label="Ends" required><Input type="date" value={form.validTo} onChange={(event) => setForm({ ...form, validTo: event.target.value })} required /></FormField></div>
      <FormField label="Description"><Textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></FormField>
      <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => navigate('/app/promotions')}>Cancel</Button><Button type="submit" icon={RiPercentLine} loading={busy}>Create promotion</Button></div>
    </form>
  </div>
}
