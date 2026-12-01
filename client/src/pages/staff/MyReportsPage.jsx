import { useCallback, useEffect, useState } from 'react'
import { RiCalendarLine, RiCheckboxCircleLine, RiDownloadLine, RiFileChartLine, RiRefreshLine, RiTimeLine } from 'react-icons/ri'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import { Table, TableShell } from '../../components/ui/DataTable'
import { FormField, Input, Select } from '../../components/ui/FormField'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, branchesApi, downloadCsv, reportsApi } from '../../lib/api'
import { addDaysIso, todayIso, unwrapList } from '../../lib/owner'
import { useSession } from '../../stores/session'
import { ROLES } from '../../lib/auth'

export default function MyReportsPage() {
  const { user } = useSession()
  const isDispatch = user?.role === ROLES.DISPATCH
  const [branches, setBranches] = useState([])
  const [report, setReport] = useState(null)
  const [from, setFrom] = useState(() => addDaysIso(todayIso(), -30))
  const [to, setTo] = useState(todayIso())
  const [branchId, setBranchId] = useState('')
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const params = { from, to, branchId: branchId || undefined, status: status || undefined, limit: 200 }
  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await reportsApi.getMyReport(params)
      setReport(result?.data ?? result)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not generate your report')
    } finally {
      setLoading(false)
    }
  // params are intentionally keyed by their primitive filters.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, branchId, status])

  useEffect(() => {
    branchesApi.list({ limit: 100 }).then((result) => setBranches(unwrapList(result))).catch(() => setBranches([]))
    load()
  }, [load])

  const summary = report?.summary ?? {}
  const rows = report?.rows ?? []
  const metrics = isDispatch
    ? [
        { label: 'Orders handled', value: summary.orderCount ?? 0, icon: RiFileChartLine },
        { label: 'Completed orders', value: summary.completedOrders ?? 0, icon: RiCheckboxCircleLine },
        { label: 'Transfers handled', value: summary.transferCount ?? 0, icon: RiCalendarLine },
        { label: 'Completed transfers', value: summary.completedTransfers ?? 0, icon: RiCheckboxCircleLine },
      ]
    : [
        { label: 'Appointments', value: summary.appointmentCount ?? 0, icon: RiCalendarLine },
        { label: 'Completed appointments', value: summary.completedAppointments ?? 0, icon: RiCheckboxCircleLine },
        { label: 'Attended shifts', value: summary.attendedShifts ?? 0, icon: RiTimeLine },
        { label: 'Worked hours', value: `${(Number(summary.workedMinutes ?? 0) / 60).toFixed(1)} h`, icon: RiTimeLine },
      ]

  const columns = [
    { key: 'activity_type', label: 'Activity', priority: 'primary', mobileSlot: 'title' },
    { key: 'activity_date', label: 'Date', priority: 'primary', mobileSlot: 'meta' },
    { key: 'branch_name', label: 'Branch / route', priority: 'secondary' },
    { key: 'description', label: 'Details', priority: 'primary', mobileSlot: 'value' },
    { key: 'status', label: 'Status', priority: 'primary', mobileSlot: 'status' },
    { key: 'start_time', label: 'Started', priority: 'secondary' },
    { key: 'end_time', label: 'Ended', priority: 'secondary' },
    { key: 'duration_minutes', label: 'Minutes', priority: 'supporting', align: 'right' },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title={isDispatch ? 'Dispatch reports' : 'My reports'}
        lede={isDispatch ? 'Review your order and stock handoffs for a selected period.' : 'Review your appointments and attendance for a selected period.'}
        actions={(
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon={RiRefreshLine} loading={loading} onClick={load}>Generate report</Button>
            <Button variant="secondary" icon={RiDownloadLine} disabled={!report} onClick={() => downloadCsv('/reports/my', params, isDispatch ? 'dispatch-activity' : 'my-activity')}>Download CSV</Button>
          </div>
        )}
      />
      {error && <ErrorState message={error} />}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Report filters">
        <FormField label="From"><Input type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} /></FormField>
        <FormField label="To"><Input type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} /></FormField>
        <FormField label="Branch">
          <Select value={branchId} onChange={(event) => setBranchId(event.target.value)}>
            <option value="">All assigned branches</option>
            {branches.map((branch) => <option key={branch.branch_id} value={branch.branch_id}>{branch.name}</option>)}
          </Select>
        </FormField>
        <FormField label="Status">
          <Select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All statuses</option>
            {(isDispatch ? ['draft', 'dispatched', 'partially_received', 'received', 'discrepancy_flagged', 'closed', 'in_transit', 'completed', 'cancelled'] : ['scheduled', 'confirmed', 'completed', 'cancelled', 'no_show', 'open', 'closed', 'auto_closed', 'edited']).map((value) => <option key={value} value={value}>{value.replace(/_/g, ' ')}</option>)}
          </Select>
        </FormField>
      </section>
      {loading && !report ? <LoadingState label="Generating your report…" /> : (
        <>
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Report summary">
            {metrics.map(({ label, value, icon: Icon }) => (
              <article key={label} className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-slate-800 text-indigo-300"><Icon aria-hidden="true" /></div>
                <p className="text-2xl font-semibold tabular-nums text-white">{value}</p>
                <p className="mt-1 text-xs text-slate-500">{label}</p>
              </article>
            ))}
          </section>
          <TableShell title="Activity" description={`${rows.length} records in the selected range`}>
            <Table cols={columns} rows={rows.map((row, index) => ({ ...row, id: `${row.activity_type}-${row.activity_date}-${index}` }))} emptyLabel="No activity matches these filters." />
          </TableShell>
        </>
      )}
    </div>
  )
}
