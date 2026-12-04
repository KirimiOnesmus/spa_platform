import { useCallback, useState } from 'react'
import { RiChatQuoteLine } from 'react-icons/ri'
import { TableShell, Table } from '../../components/ui/DataTable'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import StatusBadge from '../../components/ui/StatusBadge'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { FormField, Textarea } from '../../components/ui/FormField'
import Modal from '../../components/ui/Modal'
import { reviewsApi } from '../../lib/api'
import { formatDate } from '../../lib/owner'
import { useServerList } from '../../lib/useServerList'

export default function ReviewsPage() {
  const [search, setSearch] = useState('')
  const [active, setActive] = useState(null)
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState(false)

  const fetchPage = useCallback((params) => reviewsApi.list(params), [])
  const { rows, loading, error, setError, reload: load, pagination } = useServerList(fetchPage, { search: search.trim() }, (items) => items.map((r) => ({ ...r, id: r.rating_id })))

  async function save() {
    setBusy(true)
    try {
      await reviewsApi.respond(active.rating_id, { ownerResponse: reply, publishedAsTestimonial: active.publish })
      setActive(null)
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save response')
    } finally {
      setBusy(false)
    }
  }

  const cols = [
    { key: 'customer', label: 'Customer', priority: 'primary', mobileSlot: 'title', render: (r) => r.customer_name },
    { key: 'score', label: 'Score', priority: 'primary', mobileSlot: 'value', align: 'right', render: (r) => `${r.score}/5` },
    { key: 'status', label: 'Testimonial', priority: 'primary', mobileSlot: 'status', render: (r) => <StatusBadge status={r.published_as_testimonial ? 'published' : 'draft'} /> },
    { key: 'date', label: 'Date', priority: 'secondary', mobileSlot: 'meta', render: (r) => formatDate(r.created_at) },
    { key: 'subject', label: 'About', priority: 'secondary', mobileSlot: 'expand', render: (r) => r.subject_name || r.rating_type },
    { key: 'comment', label: 'Feedback', priority: 'supporting', mobileSlot: 'expand', render: (r) => <span className="line-clamp-2">{r.comment || '—'}</span> },
  ]

  if (loading) return <LoadingState label="Loading reviews…" />

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reviews"
        lede="Reply to feedback and choose which reviews to publish as testimonials."
      />
      {error && <ErrorState message={error.message || error} />}
      <TableShell search={search} onSearch={setSearch}>
        {rows.length === 0 ? <EmptyState icon={RiChatQuoteLine} title="No reviews yet." /> : (
          <Table cols={cols} rows={rows} pagination={pagination} onRowClick={(r) => { setActive({ ...r, publish: Boolean(r.published_as_testimonial) }); setReply(r.owner_response || '') }} />
        )}
      </TableShell>
      {active && (
        <Modal title={`Review from ${active.customer_name}`} eyebrow={`${active.score}/5`} onClose={() => setActive(null)}>
          <div className="space-y-4">
            <p className="text-sm text-slate-300">{active.comment || 'No written comment.'}</p>
            <FormField label="Your reply">
              <Textarea value={reply} onChange={(e) => setReply(e.target.value)} />
            </FormField>
            <label className="flex items-center gap-2 text-sm text-slate-300">
              <input type="checkbox" checked={active.publish} onChange={(e) => setActive({ ...active, publish: e.target.checked })} />
              Publish as a public testimonial
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setActive(null)}>Cancel</Button>
              <Button loading={busy} onClick={save}>Save</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
