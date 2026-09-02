import { useCallback, useEffect, useState } from 'react'
import StatusBadge from '../../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, aiApi } from '../../lib/api'
import { unwrapList } from '../../lib/owner'

export default function AiActivityPage() {
  const [rows, setRows] = useState([])
  const [status, setStatus] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    try {
      const [activity, aiStatus] = await Promise.all([
        aiApi.activity({ limit: 50 }),
        aiApi.status(),
      ])
      setRows(unwrapList(activity))
      setStatus(aiStatus)
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load AI activity')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  if (loading) return <LoadingState label="Loading AI activity…" />

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-white">AI activity</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          The local assistant answers from live salon tools only. It cannot confirm a booking until payment is verified, and it cannot invent product stock.
        </p>
      </div>
      {error && <ErrorState message={error} />}
      {status && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 grid sm:grid-cols-3 gap-4 text-sm">
          <div>
            <p className="text-xs text-slate-500">Provider</p>
            <p className="text-slate-200 mt-1">{status.reachable ? 'Local model' : 'Deterministic fallback'}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Model</p>
            <p className="text-slate-200 mt-1">{status.model || '—'}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Ollama</p>
            <p className="text-slate-200 mt-1">{status.reachable ? 'Reachable' : 'Not running — fallback is used'}</p>
          </div>
          {status.detail && (
            <p className="sm:col-span-3 text-xs text-slate-500">{status.detail}</p>
          )}
        </div>
      )}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        {rows.length === 0 && (
          <EmptyState title="No tool calls yet" body="When a customer chats, each service, stock, availability, and hold check is listed here." />
        )}
        <div className="divide-y divide-slate-800">
          {rows.map((row) => (
            <div key={row.tool_call_id} className="px-5 py-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <p className="text-white font-medium">{row.tool_name}</p>
                <StatusBadge status={row.status} />
              </div>
              <p className="text-xs text-slate-500 mt-1">{row.input_summary}</p>
              <p className="text-xs text-slate-400 mt-1">{row.result_summary}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
