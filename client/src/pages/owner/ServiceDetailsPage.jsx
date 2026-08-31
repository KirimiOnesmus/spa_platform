import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { RiArrowLeftLine } from 'react-icons/ri'
import Button from '../../components/ui/Button'
import StatusBadge from '../../components/ui/StatusBadge'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, reportsApi, servicesApi } from '../../lib/api'
import { money } from '../../lib/owner'

export default function ServiceDetailsPage() {
  const { serviceId } = useParams()
  const navigate = useNavigate()
  const [service, setService] = useState(null)
  const [analytics, setAnalytics] = useState([])
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const [s, ratings] = await Promise.all([
        servicesApi.get(serviceId),
        reportsApi.getRevenueByService({}).catch(() => []),
      ])
      setService(s)
      const list = Array.isArray(ratings) ? ratings : ratings?.data ?? []
      setAnalytics(list.filter((row) => row.service_id === serviceId || row.service_name === s.name))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load service')
    }
  }, [serviceId])

  useEffect(() => { load() }, [load])

  async function deactivate() {
    if (!window.confirm('Hide this service? Past appointments stay in the records.')) return
    setBusy(true)
    try {
      await servicesApi.update(serviceId, { isActive: false })
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not deactivate service')
    } finally {
      setBusy(false)
    }
  }

  if (!service && !error) return <LoadingState label="Loading service…" />
  if (error && !service) return <ErrorState message={error} />

  const stats = analytics[0] || {}

  return (
    <div className="max-w-3xl space-y-5">
      <Button variant="ghost" icon={RiArrowLeftLine} onClick={() => navigate('/app/services')}>Back</Button>
      {error && <ErrorState message={error} />}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">{service.name}</h1>
          <p className="text-sm text-slate-500">{service.category_name || 'Uncategorised'} · {service.duration_minutes} min</p>
        </div>
        <StatusBadge status={service.is_active ? 'Active' : 'Inactive'} />
      </div>
      <p className="text-sm text-slate-400">{service.description || 'No description.'}</p>
      {service.image_url && <img src={service.image_url} alt="" className="max-h-56 rounded-2xl object-cover border border-slate-800" />}
      <div className="grid sm:grid-cols-3 gap-3">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4"><p className="text-xs text-slate-500">Price</p><p className="text-lg text-white">{money(service.base_price)}</p></div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4"><p className="text-xs text-slate-500">Bookings</p><p className="text-lg text-white">{stats.appointment_count ?? stats.booking_count ?? '—'}</p></div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4"><p className="text-xs text-slate-500">Revenue</p><p className="text-lg text-emerald-400">{stats.total_revenue != null || stats.revenue != null ? money(stats.total_revenue ?? stats.revenue) : '—'}</p></div>
      </div>
      {service.is_active ? (
        <Button variant="danger" loading={busy} onClick={deactivate}>Deactivate service</Button>
      ) : (
        <Button loading={busy} onClick={async () => { setBusy(true); await servicesApi.update(serviceId, { isActive: true }); await load(); setBusy(false) }}>Reactivate</Button>
      )}
    </div>
  )
}
