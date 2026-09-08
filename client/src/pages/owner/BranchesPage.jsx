import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RiAddLine, RiBuildingLine, RiEditLine, RiMapPinLine } from 'react-icons/ri'
import Button from '../../components/ui/Button'
import StatusBadge from '../../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, branchesApi } from '../../lib/api'
import { unwrapList } from '../../lib/owner'
import { notifyError } from '../../lib/toast'

function locationLabel(type) {
  if (type === 'main') return 'Main branch'
  if (type === 'warehouse') return 'Warehouse'
  return 'Branch'
}

export default function BranchesPage() {
  const navigate = useNavigate()
  const [branches, setBranches] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const res = await branchesApi.list({ limit: 100 })
      setBranches(unwrapList(res))
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Could not load branches'
      setError(message)
      notifyError(message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  if (loading) return <LoadingState label="Loading branches…" />

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Branches</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {branches.length} locations. Mark one as the main branch for the public website. Warehouses stay off the public site.
          </p>
        </div>
        <Button icon={RiAddLine} onClick={() => navigate('/app/branches/new')}>Add Branch</Button>
      </div>

      {error && <ErrorState message={error} />}

      {branches.length === 0 ? (
        <EmptyState
          icon={RiBuildingLine}
          title="No branches yet."
          body="Add a location. It will be ready for the public site once you publish it."
          action={<Button icon={RiAddLine} onClick={() => navigate('/app/branches/new')}>Add Branch</Button>}
        />
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {branches.map((b) => {
            const verified = b.payment_verification_status === 'verified'
            const type = b.location_type
            return (
              <div
                key={b.branch_id}
                role="link"
                tabIndex={0}
                className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden cursor-pointer hover:border-slate-700"
                onClick={() => navigate(`/app/branches/${b.branch_id}`)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    navigate(`/app/branches/${b.branch_id}`)
                  }
                }}
              >
                {b.image_url ? (
                  <img src={b.image_url} alt="" className="h-28 w-full object-cover" />
                ) : null}
                <div className="p-5">
                  <div className="flex items-start justify-between mb-4">
                    <div className="w-10 h-10 bg-indigo-500/10 border border-indigo-500/20 rounded-xl flex items-center justify-center">
                      <RiBuildingLine className="text-indigo-400 text-lg" />
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={b.is_active ? 'Active' : 'Inactive'} />
                      <button
                        type="button"
                        aria-label={`Edit ${b.name}`}
                        className="p-1.5 rounded-lg text-slate-600 hover:text-indigo-400 hover:bg-indigo-500/10"
                        onClick={(event) => {
                          event.stopPropagation()
                          navigate(`/app/branches/${b.branch_id}`)
                        }}
                      >
                        <RiEditLine />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold text-white">{b.name}</h3>
                    <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] uppercase tracking-wide text-slate-400">
                      {locationLabel(type)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 flex items-center gap-1 mt-1">
                    <RiMapPinLine /> {[b.town, b.address].filter(Boolean).join(' · ') || 'No address'}
                  </p>
                  {b.description ? (
                    <p className="text-xs text-slate-500 mt-2 line-clamp-2">{b.description}</p>
                  ) : null}
                  <div className="mt-4 pt-4 border-t border-slate-800 grid grid-cols-2 gap-3">
                    <div>
                      <p className="text-xs text-slate-600">Phone</p>
                      <p className="text-sm text-slate-300 font-medium">{b.phone || '—'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-600">Public site</p>
                      <p className="text-sm text-slate-300 font-medium">{type === 'warehouse' ? 'Warehouse' : b.is_public ? 'Visible' : 'Hidden'}</p>
                    </div>
                    <div className="col-span-2">
                      <p className="text-xs text-slate-600 mb-1">Payments</p>
                      <StatusBadge status={verified ? 'verified' : 'unverified'} />
                      <p className="text-xs text-slate-500 mt-1">
                        {verified
                          ? `${b.payment_provider} · ${b.payment_account_name}`
                          : 'Waiting for platform admin to configure this branch.'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
