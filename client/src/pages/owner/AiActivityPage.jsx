import { useCallback, useEffect, useState } from 'react'
import PageHeader from '../../components/ui/PageHeader'
import StatusBadge from '../../components/ui/StatusBadge'
import { Table, TableShell } from '../../components/ui/DataTable'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { aiApi } from '../../lib/api'
import { useServerList } from '../../lib/useServerList'

export default function AiActivityPage() {
  const [status, setStatus] = useState(null)
  const [statusError, setStatusError] = useState(null)
  const fetchPage = useCallback((params) => aiApi.activity(params), [])
  const { rows, loading, error, pagination } = useServerList(fetchPage)

  useEffect(() => { aiApi.status().then(setStatus).catch((err) => setStatusError(err.message || 'Could not load AI status')) }, [])

  if (loading) return <LoadingState label="Loading AI activity…" />

  return (
    <div className="space-y-5">
      <PageHeader
        title="AI activity"
        lede="The local assistant answers from live salon tools only. It cannot confirm a booking until payment is verified, and it cannot invent product stock."
      />
      {(error || statusError) && <ErrorState message={error?.message || statusError} />}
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
      <TableShell title="Tool calls">
        <Table
          cols={[
            { key: 'tool', label: 'Tool', priority: 'primary', mobileSlot: 'title', render: (row) => <span className="font-medium text-slate-200">{row.tool_name}</span> },
            { key: 'status', label: 'Status', priority: 'primary', mobileSlot: 'status', render: (row) => <StatusBadge status={row.status} /> },
            { key: 'input', label: 'Input', priority: 'secondary', mobileSlot: 'meta', render: (row) => <span className="line-clamp-1">{row.input_summary || '—'}</span> },
            { key: 'result', label: 'Result', priority: 'supporting', mobileSlot: 'expand', render: (row) => row.result_summary || '—' },
          ]}
          rows={rows.map((row) => ({ ...row, id: row.tool_call_id }))}
          pagination={pagination}
          emptyLabel="No tool calls yet. When a customer chats, each service, stock, availability, and hold check is listed here."
        />
      </TableShell>
    </div>
  )
}
