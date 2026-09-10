import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RiShoppingCartLine } from 'react-icons/ri'
import { TableShell, Table } from '../../components/ui/DataTable'
import StatusBadge from '../../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { FormField, Select } from '../../components/ui/FormField'
import PageHeader from '../../components/ui/PageHeader'
import { ApiError, branchesApi, ordersApi } from '../../lib/api'
import { formatDate, money, unwrapList, useAutoRefresh } from '../../lib/owner'

export default function OrdersPage() {
  const navigate = useNavigate()
  const [rows, setRows] = useState([])
  const [branches, setBranches] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [branchId, setBranchId] = useState('')

  const load = useCallback(async () => {
    try {
      const [list, branchRes] = await Promise.all([
        ordersApi.list({ limit: 100, status: status || undefined, branchId: branchId || undefined }),
        branchesApi.list({ limit: 100 }),
      ])
      setRows(unwrapList(list).map((r) => ({ ...r, id: r.order_id })))
      setBranches(unwrapList(branchRes))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load orders')
    } finally {
      setLoading(false)
    }
  }, [status, branchId])

  useEffect(() => { load() }, [load])
  useAutoRefresh(load, 8000)

  const filtered = rows.filter((r) => !search || r.customer_name?.toLowerCase().includes(search.toLowerCase()) || String(r.order_id).includes(search))
  const cols = [
    { key: 'customer', label: 'Customer', priority: 'primary', mobileSlot: 'title', render: (r) => <span className="font-medium text-slate-200">{r.customer_name}</span> },
    { key: 'amount', label: 'Amount', priority: 'primary', mobileSlot: 'value', align: 'right', render: (r) => <span className="text-emerald-400 font-medium">{money(r.total_amount)}</span> },
    { key: 'status', label: 'Status', priority: 'primary', mobileSlot: 'status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'date', label: 'Date', priority: 'secondary', mobileSlot: 'meta', render: (r) => <span className="text-slate-500 text-xs">{formatDate(r.created_at)}</span> },
    { key: 'id', label: 'Order', priority: 'supporting', mobileSlot: 'expand', render: (r) => <span className="font-mono text-xs text-slate-400">{String(r.order_id).slice(0, 8)}</span> },
    { key: 'branch', label: 'Branch', priority: 'supporting', mobileSlot: 'expand', render: (r) => r.branch_name },
  ]

  if (loading) return <LoadingState label="Loading orders…" />

  return (
    <div className="space-y-5">
      <PageHeader
        title="Orders"
        lede={`${filtered.length} orders · auto-refreshing`}
      />
      {error && <ErrorState message={error} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Branch">
          <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
            <option value="">All branches</option>
            {branches.map((b) => <option key={b.branch_id} value={b.branch_id}>{b.name}</option>)}
          </Select>
        </FormField>
        <FormField label="Status">
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {['pending_payment','confirmed','preparing','ready_for_pickup','out_for_delivery','in_transit','completed','cancelled','returned'].map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
          </Select>
        </FormField>
      </div>
      <TableShell search={search} onSearch={setSearch}>
        {filtered.length === 0 ? <EmptyState icon={RiShoppingCartLine} title="No orders found." /> : (
          <Table cols={cols} rows={filtered} onRowClick={(r) => navigate(`/app/orders/${r.order_id}`)} />
        )}
      </TableShell>
    </div>
  )
}
