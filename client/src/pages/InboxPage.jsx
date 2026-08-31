import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RiBellLine } from 'react-icons/ri'
import Button from '../components/ui/Button'
import { FormField, Input, Select, Textarea } from '../components/ui/FormField'
import Modal from '../components/ui/Modal'
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States'
import { ApiError, inboxApi, platformApi, usersApi } from '../lib/api'
import { unwrapList } from '../lib/owner'
import { useSession } from '../stores/session'
import { ROLES } from '../lib/auth'

export default function InboxPage({ platform = false }) {
  const { user } = useSession()
  const navigate = useNavigate()
  const [rows, setRows] = useState([])
  const [unread, setUnread] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [compose, setCompose] = useState(null)
  const [people, setPeople] = useState([])
  const canCompose = platform || [ROLES.OWNER, ROLES.MANAGER].includes(user?.role)

  const load = useCallback(async () => {
    try {
      const res = platform ? await platformApi.listNotices() : await inboxApi.list({ limit: 50 })
      setRows(unwrapList(res))
      setUnread(res?.meta?.unread || 0)
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load inbox')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function open(row) {
    try {
      if (!row.read_at) await inboxApi.markRead(row.message_id)
      if (row.link) navigate(row.link)
      await load()
    } catch {
      await load()
    }
  }

  async function send(event) {
    event.preventDefault()
    try {
      if (platform) {
        await platformApi.postNotice({ title: compose.title, body: compose.body, link: compose.link || undefined })
      } else {
        await inboxApi.compose({
          audience: compose.audience,
          recipientUserId: compose.audience === 'user' ? compose.recipientUserId : undefined,
          title: compose.title,
          body: compose.body,
        })
      }
      setCompose(null)
      await load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send notice')
    }
  }

  async function startCompose() {
    if (!platform) {
      try {
        const list = await usersApi.list({ limit: 100 })
        setPeople(unwrapList(list))
      } catch {
        setPeople([])
      }
    }
    setCompose({ audience: platform ? 'platform' : 'tenant', recipientUserId: '', title: '', body: '', link: '' })
  }

  if (loading) return <LoadingState label="Loading inbox…" />

  return (
    <div className="mx-auto max-w-full space-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">{platform ? 'System notices' : 'Inbox'}</h1>
          <p className="text-sm text-slate-500">{unread} unread</p>
        </div>
        {canCompose && <Button onClick={startCompose}>{platform ? 'Send notice' : 'Message team'}</Button>}
      </div>
      {error && <ErrorState message={error} />}
      {rows.length === 0 ? (
        <EmptyState icon={RiBellLine} title="No messages yet." body="Notices from your salon and the platform appear here." />
      ) : rows.map((row) => (
        <button key={row.message_id} type="button" onClick={() => open(row)} className={`w-full rounded-2xl border px-5 py-4 text-left ${row.read_at ? 'border-slate-800 bg-slate-900' : 'border-indigo-500/30 bg-indigo-500/5'}`}>
          <p className="text-sm font-semibold text-white">{row.title}</p>
          <p className="mt-1 text-sm text-slate-400">{row.body}</p>
          <p className="mt-2 text-xs text-slate-500">{row.sender_name || 'System'} · {row.audience}</p>
        </button>
      ))}
      {compose && (
        <Modal title={platform ? 'Platform notice' : 'Send message'} onClose={() => setCompose(null)}>
          <form className="space-y-4" onSubmit={send}>
            {!platform && (
              <FormField label="Audience">
                <Select value={compose.audience} onChange={(e) => setCompose({ ...compose, audience: e.target.value })}>
                  <option value="tenant">Everyone in this salon</option>
                  <option value="user">One person</option>
                </Select>
              </FormField>
            )}
            {compose.audience === 'user' && (
              <FormField label="Recipient">
                <Select value={compose.recipientUserId} onChange={(e) => setCompose({ ...compose, recipientUserId: e.target.value })} required>
                  <option value="">Select</option>
                  {people.map((p) => <option key={p.user_id} value={p.user_id}>{p.name}</option>)}
                </Select>
              </FormField>
            )}
            <FormField label="Title"><Input value={compose.title} onChange={(e) => setCompose({ ...compose, title: e.target.value })} required /></FormField>
            <FormField label="Message"><Textarea value={compose.body} onChange={(e) => setCompose({ ...compose, body: e.target.value })} required /></FormField>
            {platform && <FormField label="Link"><Input value={compose.link} onChange={(e) => setCompose({ ...compose, link: e.target.value })} /></FormField>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setCompose(null)}>Cancel</Button>
              <Button type="submit">Send</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
