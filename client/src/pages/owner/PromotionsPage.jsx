import { useCallback, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RiAddLine, RiPercentLine } from 'react-icons/ri'
import { TableShell, Table } from '../../components/ui/DataTable'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import StatusBadge from '../../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { promotionsApi } from '../../lib/api'
import { formatDate } from '../../lib/owner'
import { useServerList } from '../../lib/useServerList'

export default function PromotionsPage() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')

  const fetchPage = useCallback((params) => promotionsApi.list(params), [])
  const { rows, loading, error, pagination } = useServerList(fetchPage, { search: search.trim() }, (items) => items.map((r) => ({ ...r, id: r.promotion_id })))

  const cols = [
    { key: 'name', label: 'Promotion', priority: 'primary', mobileSlot: 'title', render: (r) => <span className="font-medium text-slate-200">{r.name}</span> },
    { key: 'value', label: 'Value', priority: 'primary', mobileSlot: 'value', align: 'right', render: (r) => r.discount_type === 'percentage' ? `${r.discount_value}%` : `KES ${r.discount_value}` },
    { key: 'status', label: 'Status', priority: 'primary', mobileSlot: 'status', render: (r) => <StatusBadge status={r.is_active ? 'Active' : 'Inactive'} /> },
    { key: 'window', label: 'Valid', priority: 'secondary', mobileSlot: 'meta', render: (r) => `${formatDate(r.valid_from)} – ${formatDate(r.valid_to)}` },
    { key: 'code', label: 'Code', priority: 'supporting', mobileSlot: 'expand', render: (r) => r.promo_code || '—' },
  ]

  if (loading) return <LoadingState label="Loading promotions…" />

  return (
    <div className="space-y-5">
      <PageHeader
        title="Promotions"
        lede="Codes and discounts. Personal customer rewards also appear here."
        actions={<Button icon={RiAddLine} onClick={() => navigate('/app/promotions/new')}>Add promotion</Button>}
      />
      {error && <ErrorState message={error.message || error} />}
      <TableShell search={search} onSearch={setSearch}>
        {rows.length === 0 ? <EmptyState icon={RiPercentLine} title="No promotions yet." /> : <Table cols={cols} rows={rows} pagination={pagination} />}
      </TableShell>
    </div>
  )
}
