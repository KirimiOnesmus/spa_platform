import { useCallback, useEffect, useState } from 'react'
import Button from '../../components/ui/Button'
import StatusBadge from '../../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, aiApi } from '../../lib/api'
import { unwrapList } from '../../lib/owner'

export default function PlatformAiPage() {
  const [status, setStatus] = useState(null)
  const [activity, setActivity] = useState([])
  const [tenants, setTenants] = useState([])
  const [handoffs, setHandoffs] = useState([])
  const [error, setError] = useState(null)
  const [savingId, setSavingId] = useState(null)

  const load = useCallback(async () => {
    try {
      const [statusRes, activityRes, tenantRes, handoffRes] = await Promise.allSettled([
        aiApi.platformStatus(),
        aiApi.platformActivity({ limit: 40 }),
        aiApi.platformTenants({ limit: 50 }),
        aiApi.platformHandoffs({ limit: 40, status: 'pending' }),
      ])
      if (statusRes.status === 'rejected') {
        throw statusRes.reason
      }
      setStatus(statusRes.value)
      setActivity(activityRes.status === 'fulfilled' ? unwrapList(activityRes.value) : [])
      setTenants(tenantRes.status === 'fulfilled' ? unwrapList(tenantRes.value) : [])
      setHandoffs(handoffRes.status === 'fulfilled' ? unwrapList(handoffRes.value) : [])
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load AI status')
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function toggleAi(tenant) {
    setSavingId(tenant.tenant_id)
    try {
      await aiApi.updateTenantAi(tenant.tenant_id, { aiEnabled: !tenant.ai_enabled })
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update tenant AI')
    } finally {
      setSavingId(null)
    }
  }

  if (!status && !error) return <LoadingState label="Loading AI status…" />

  return (
    <div className="max-w-5xl space-y-5">
      <div>
        <h1 className="text-xl font-bold text-white">Local AI</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Platform prompt and approved tools. The model never confirms payments, invents stock, or chooses a tenant.
        </p>
      </div>
      {error && <ErrorState message={error} />}
      {status && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex gap-2">
            <StatusBadge status={status.enabled ? 'active' : 'inactive'} />
            <StatusBadge status={status.engine} />
          </div>
          <p className="text-sm text-slate-300">
            {status.agentName} · {status.provider} · {status.model} · prompt {status.promptVersion}
          </p>
          <p className="text-sm text-slate-400">{status.baseUrl}</p>
          {status.engine === 'fallback' && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-amber-200/90">
              <p className="font-medium text-amber-100">Using live-tool fallback, not Qwen.</p>
              <p className="mt-1 text-amber-200/80">{status.detail || 'Ollama is not reachable. Customer chat still answers from salon tools and will not invent prices or slots.'}</p>
              <p className="mt-2 text-xs text-amber-200/60">
                Install Ollama, keep it running, then: ollama pull {status.model}. Refresh this page. The badge should change from fallback to local.
              </p>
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
          <h2 className="font-semibold text-white">Tenant AI</h2>
          <p className="text-xs text-slate-500 mt-1">Disable public chat replies for a salon without changing the model.</p>
        </div>
        {tenants.length === 0 && (
          <EmptyState title="No tenants" body="Provision a salon to toggle its public assistant." />
        )}
        <div className="divide-y divide-slate-800">
          {tenants.map((tenant) => (
            <div key={tenant.tenant_id} className="px-5 py-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm text-white font-medium">{tenant.name}</p>
                <p className="text-xs text-slate-500">{tenant.status}</p>
              </div>
              <div className="flex items-center gap-3">
                <StatusBadge status={tenant.ai_enabled ? 'active' : 'inactive'} />
                <Button
                  size="sm"
                  variant={tenant.ai_enabled ? 'secondary' : 'primary'}
                  loading={savingId === tenant.tenant_id}
                  onClick={() => toggleAi(tenant)}
                >
                  {tenant.ai_enabled ? 'Disable' : 'Enable'}
                </Button>
              </div>
            </div>
          ))}
        </div>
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
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800">
          <h2 className="font-semibold text-white">Tool activity</h2>
          <p className="text-xs text-slate-500 mt-1">Recent approved tool calls across tenants. Summaries only; no raw chat bodies.</p>
        </div>
        {activity.length === 0 && (
          <EmptyState title="No tool calls yet" body="When a customer chats, live service, stock, hold, and payment checks appear here." />
        )}
        <div className="divide-y divide-slate-800">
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
      </div>
    </div>
  )
}
