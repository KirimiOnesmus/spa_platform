import { useCallback, useEffect, useState } from 'react'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import StatusBadge from '../../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, aiApi } from '../../lib/api'
import { unwrapList } from '../../lib/owner'
import { TablePagination } from '../../components/ui/DataTable'
import { useServerList } from '../../lib/useServerList'

const ACTIVITY_PAGE_SIZE = 9

export default function PlatformAiPage() {
  const [status, setStatus] = useState(null)
  const [activity, setActivity] = useState([])
  const [activityPage, setActivityPage] = useState(1)
  const [activityMeta, setActivityMeta] = useState({ total: 0, page: 1, pages: 1, limit: ACTIVITY_PAGE_SIZE })
  const [activityLoading, setActivityLoading] = useState(false)
  const [error, setError] = useState(null)
  const fetchTenants = useCallback((params) => aiApi.platformTenants(params), [])
  const { rows: tenants, pagination: tenantPagination, meta: tenantMeta, error: tenantError } = useServerList(fetchTenants)
  const fetchHandoffs = useCallback((params) => aiApi.platformHandoffs({ ...params, status: 'pending' }), [])
  const { rows: handoffs, pagination: handoffPagination, meta: handoffMeta, error: handoffError } = useServerList(fetchHandoffs, { status: 'pending' })

  const load = useCallback(async () => {
    try {
      setStatus(await aiApi.platformStatus())
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load AI status')
    }
  }, [])

  const loadActivity = useCallback(async () => {
    setActivityLoading(true)
    try {
      const result = await aiApi.platformActivity({ page: activityPage, limit: ACTIVITY_PAGE_SIZE })
      setActivity(unwrapList(result))
      if (result?.meta) setActivityMeta(result.meta)
    } catch (err) {
      setActivity([])
      setError(err instanceof ApiError ? err.message : 'Could not load tool activity')
    } finally {
      setActivityLoading(false)
    }
  }, [activityPage])

  useEffect(() => { load() }, [load])
  useEffect(() => { loadActivity() }, [loadActivity])

  if (!status && !error) return <LoadingState label="Loading AI status…" />

  const pageSize = Number(activityMeta.limit) || ACTIVITY_PAGE_SIZE
  const activityFrom = activity.length === 0 ? 0 : (activityPage - 1) * pageSize + 1
  const activityTo = (activityPage - 1) * pageSize + activity.length
  const activityPages = Number(activityMeta.pages) || 1

  return (
    <div className="max-w-full space-y-5">
      <PageHeader
        title="AI assistant"
        lede="Swap vendor and model names in environment variables. The assistant never confirms payments, invents stock, or chooses a tenant."
      />
      {(error || tenantError || handoffError) && <ErrorState message={error || tenantError?.message || handoffError?.message || 'Could not load AI activity'} />}
      {status && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex gap-2">
            <StatusBadge status={status.enabled ? 'active' : 'inactive'} />
            <StatusBadge status={status.engine} />
          </div>
          <p className="text-sm text-slate-300">
            {status.agentName} · {status.provider} · prompt {status.promptVersion}
          </p>
          <p className="text-sm text-slate-400">
            Informational: {status.models?.informational || status.model}
            {' · '}
            Transactional: {status.models?.transactional || status.model}
          </p>
          <p className="text-sm text-slate-400">{status.baseUrl}</p>
          {status.costCap && (
            <p className="text-sm text-slate-400">
              Monthly cap ${status.costCap.monthlyCapUsd} · enforced at ${status.costCap.enforcementCheckpointUsd}
            </p>
          )}
          {status.engine === 'fallback' && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-amber-200/90">
              <p className="font-medium text-amber-100">Using live-tool fallback, not the configured model.</p>
              <p className="mt-1 text-amber-200/80">{status.detail || 'The configured provider is not reachable. Customer chat still answers from salon tools and will not invent prices or slots.'}</p>
              {!status.hosted && (
                <p className="mt-2 text-xs text-amber-200/60">
                  For Ollama, keep it running, then: ollama pull {status.model}. Hosted vendors need AI_PROVIDER and AI_API_KEY.
                </p>
              )}
            </div>
          )}
          <p className="text-sm text-slate-400 whitespace-pre-wrap">{status.systemPrompt}</p>
          <div>
            <p className="text-xs uppercase tracking-widest text-slate-500 mb-2">Approved tools</p>
            <p className="text-sm text-slate-300">{(status.tools || []).join(', ')}</p>
          </div>
        </div>
      )}

      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800">
          <h2 className="font-semibold text-white">Tenant plans</h2>
          <p className="text-xs text-slate-500 mt-1">
            WhatsApp works on every plan. Professional and Enterprise include the assistant. Change this on the tenant page.
          </p>
        </div>
        {tenants.length === 0 && (
          <EmptyState title="No tenants" body="Provision a salon and assign a plan." />
        )}
        <div className="divide-y divide-slate-800">
          {tenants.map((tenant) => (
            <div key={tenant.tenant_id} className="px-5 py-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm text-white font-medium">{tenant.name}</p>
                <p className="text-xs text-slate-500">
                  {tenant.status} · {tenant.subscription_plan || 'no plan'}
                  {tenant.cost_used_usd != null ? ` · $${Number(tenant.cost_used_usd).toFixed(2)} used` : ''}
                </p>
              </div>
              <StatusBadge status={tenant.includes_ai_assistant || tenant.ai_enabled ? 'active' : 'inactive'} />
            </div>
          ))}
        </div>
        {tenantMeta.pages > 1 && <div className="px-5 py-3 border-t border-slate-800"><TablePagination page={tenantPagination.page} pages={tenantPagination.pages} onPageChange={tenantPagination.onPageChange} label={`${((tenantPagination.page - 1) * 9) + 1}–${Math.min(tenantPagination.page * 9, tenantMeta.total)} of ${tenantMeta.total}`} /></div>}
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800">
          <h2 className="font-semibold text-white">Pending handoffs</h2>
          <p className="text-xs text-slate-500 mt-1">Customers waiting for a person. No chat bodies are shown here.</p>
        </div>
        {handoffs.length === 0 && (
          <EmptyState title="No pending handoffs" body="When the assistant asks for a human, the request is listed here." />
        )}
        <div className="divide-y divide-slate-800">
          {handoffs.map((row) => (
            <div key={row.handoff_id} className="px-5 py-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <p className="text-white font-medium">{row.tenant_name}</p>
                <StatusBadge status={row.status} />
              </div>
              <p className="text-xs text-slate-500 mt-1">{row.channel} · {row.display_name || 'Customer'}</p>
              <p className="text-xs text-slate-400 mt-1">{row.reason}</p>
            </div>
          ))}
        </div>
        {handoffMeta.pages > 1 && <div className="px-5 py-3 border-t border-slate-800"><TablePagination page={handoffPagination.page} pages={handoffPagination.pages} onPageChange={handoffPagination.onPageChange} label={`${((handoffPagination.page - 1) * 9) + 1}–${Math.min(handoffPagination.page * 9, handoffMeta.total)} of ${handoffMeta.total}`} /></div>}
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800">
          <h2 className="font-semibold text-white">Tool activity</h2>
          <p className="text-xs text-slate-500 mt-1">Recent approved tool calls across tenants. Summaries only; no raw chat bodies.</p>
        </div>
        {activityLoading && activity.length === 0 ? (
          <LoadingState label="Loading tool activity…" />
        ) : activity.length === 0 ? (
          <EmptyState title="No tool calls yet" body="When a customer chats, live service, stock, hold, and payment checks appear here." />
        ) : (
          <div className={`divide-y divide-slate-800 ${activityLoading ? 'opacity-60' : ''}`}>
            {activity.map((row) => (
              <div key={row.tool_call_id} className="px-5 py-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-white font-medium">{row.tool_name}</p>
                  <StatusBadge status={row.status} />
                </div>
                <p className="text-xs text-slate-500 mt-1">{row.tenant_name}</p>
                <p className="text-xs text-slate-500 mt-1">{row.input_summary}</p>
                <p className="text-xs text-slate-400 mt-1">{row.result_summary}</p>
              </div>
            ))}
          </div>
        )}
        {activityMeta.total > 0 && (
          <div className="px-5 py-3 border-t border-slate-800 flex items-center justify-between gap-3 text-sm text-slate-500">
            <span>
              {activityFrom}–{activityTo} of {activityMeta.total}
            </span>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={activityPage <= 1 || activityLoading}
                onClick={() => setActivityPage((page) => page - 1)}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={activityPage >= activityPages || activityLoading}
                onClick={() => setActivityPage((page) => page + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
