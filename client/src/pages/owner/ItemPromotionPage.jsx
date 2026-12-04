import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { RiArrowLeftLine, RiPercentLine } from 'react-icons/ri'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import { FormField, Input, Textarea } from '../../components/ui/FormField'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, inventoryApi, promotionsApi, servicesApi } from '../../lib/api'

const formatMoney = (amount) => `KES ${Number(amount || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export default function ItemPromotionPage() {
  const { itemType, itemId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [item, setItem] = useState(location.state?.item || null)
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const getItem = itemType === 'service' ? servicesApi.get(itemId) : inventoryApi.getProduct(itemId)
    getItem.then((value) => {
      if (!active) return
      setItem(value)
      const today = new Date().toISOString().slice(0, 10)
      setForm({ name: `${value.name} promotion`, description: '', discountValue: 10, validFrom: today, validTo: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10) })
    }).catch((err) => { if (active) setError(err instanceof ApiError ? err.message : 'Could not load item') })
    return () => { active = false }
  }, [itemId, itemType])

  const price = Number(itemType === 'service' ? item?.base_price : item?.unit_price) || 0
  const calculation = useMemo(() => {
    const discount = Math.min(price, price * Math.min(100, Math.max(0, Number(form?.discountValue) || 0)) / 100)
    return { discount, final: Math.max(0, price - discount) }
  }, [price, form?.discountValue])

  async function save(event) {
    event.preventDefault(); setBusy(true); setError('')
    try {
      await promotionsApi.create({
        name: form.name.trim(), description: form.description.trim() || undefined,
        discountType: 'percentage', discountValue: Number(form.discountValue),
        appliesTo: itemType === 'service' ? 'services' : 'products',
        serviceIds: itemType === 'service' ? [itemId] : undefined,
        productIds: itemType === 'product' ? [itemId] : undefined,
        validFrom: `${form.validFrom}T00:00:00.000Z`, validTo: `${form.validTo}T23:59:59.000Z`,
      })
      navigate('/app/promotions')
    } catch (err) { setError(err instanceof ApiError ? err.message : 'Could not create promotion') }
    finally { setBusy(false) }
  }

  if (error && !item) return <ErrorState message={error} />
  if (!item || !form) return <LoadingState label="Loading promotion details…" />
  return <div className="mx-auto max-w-4xl space-y-4">
    <Button variant="ghost" icon={RiArrowLeftLine} onClick={() => navigate(-1)}>Back</Button>
    <PageHeader title="Create promotion" lede={`Set a percentage offer for ${item.name}. The promotion starts active on the selected date.`} />
    {error && <ErrorState message={error} />}
    <form className="dashboard-card space-y-5 p-5" onSubmit={save}>
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4"><p className="text-sm font-medium text-white">{item.name}</p><p className="mt-1 text-xs text-slate-400">Current price · {formatMoney(price)}</p></div>
      <div className="grid gap-4 md:grid-cols-2">
        <FormField label="Promotion name" required><Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required /></FormField>
        <FormField label="Discount percentage" required><Input type="number" min="0.01" max="100" step="0.01" value={form.discountValue} onChange={(event) => setForm({ ...form, discountValue: event.target.value })} required /></FormField>
      </div>
      <div className="grid grid-cols-3 gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-center"><div><p className="text-xs text-slate-500">Previous price</p><p className="mt-1 text-sm text-slate-300">{formatMoney(price)}</p></div><div><p className="text-xs text-slate-500">Discount</p><p className="mt-1 text-sm text-rose-300">−{formatMoney(calculation.discount)}</p></div><div><p className="text-xs text-slate-500">New price</p><p className="mt-1 text-sm font-semibold text-emerald-300">{formatMoney(calculation.final)}</p></div></div>
      <div className="grid gap-4 md:grid-cols-2"><FormField label="Starts" required><Input type="date" value={form.validFrom} onChange={(event) => setForm({ ...form, validFrom: event.target.value })} required /></FormField><FormField label="Ends" required><Input type="date" value={form.validTo} onChange={(event) => setForm({ ...form, validTo: event.target.value })} required /></FormField></div>
      <FormField label="Description"><Textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></FormField>
      <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => navigate(-1)}>Cancel</Button><Button type="submit" icon={RiPercentLine} loading={busy}>Create promotion</Button></div>
    </form>
  </div>
}
