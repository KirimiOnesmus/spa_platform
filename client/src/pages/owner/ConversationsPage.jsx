import { useCallback, useEffect, useRef, useState } from 'react'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import StatusBadge from '../../components/ui/StatusBadge'
import { TablePagination } from '../../components/ui/DataTable'
import { Textarea } from '../../components/ui/FormField'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, conversationsApi } from '../../lib/api'
import { unwrapList } from '../../lib/owner'
import { useServerList } from '../../lib/useServerList'

function titleOf(row) {
  return row.customer_name || row.display_name || row.channel_identifier || 'Conversation'
}

function preview(text) {
  const t = String(text || '').replace(/\s+/g, ' ').trim()
  if (!t) return 'No messages yet'
  return t.length > 72 ? `${t.slice(0, 72)}…` : t
}

export default function ConversationsPage() {
  const [selectedId, setSelectedId] = useState(null)
  const [thread, setThread] = useState(null)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const bottomRef = useRef(null)

  const fetchPage = useCallback((params) => conversationsApi.list(params), [])
  const { rows, loading, error: listError, pagination, reload: loadList } = useServerList(fetchPage)

  const loadThread = useCallback(async (id) => {
    if (!id) return
    try {
      const data = await conversationsApi.get(id)
      setThread(data)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load the conversation')
    }
  }, [])

  useEffect(() => {
    if (!selectedId) return undefined
    loadThread(selectedId)
    const timer = setInterval(() => loadThread(selectedId), 4000)
    return () => clearInterval(timer)
  }, [selectedId, loadThread])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' })
  }, [thread?.messages?.length])

  async function send(event) {
    event.preventDefault()
    if (!selectedId || !draft.trim()) return
    setBusy(true)
    try {
      await conversationsApi.reply(selectedId, draft.trim())
      setDraft('')
      await Promise.all([loadThread(selectedId), loadList()])
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send the reply')
    } finally {
      setBusy(false)
    }
  }

  async function takeOver() {
    if (!selectedId) return
    setBusy(true)
    try {
      await conversationsApi.handoff(selectedId, true)
      await loadThread(selectedId)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not take over this chat')
    } finally {
      setBusy(false)
    }
  }

  async function release() {
    if (!selectedId) return
    setBusy(true)
    try {
      await conversationsApi.handoff(selectedId, false)
      await loadThread(selectedId)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not return this chat to scripted replies')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <LoadingState label="Loading conversations…" />

  const conversation = thread?.conversation
  const messages = thread?.messages || []

  return (
    <div className="space-y-4">
      <PageHeader
        title="Conversations"
        lede="WhatsApp and website chat share this inbox. Scripted replies never confirm a booking."
      />
      {(error || listError) && <ErrorState message={listError?.message || error} />}
      <div className="grid lg:grid-cols-[320px_minmax(0,1fr)] gap-4 min-h-[560px]">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          {rows.length === 0 && (
            <EmptyState title="No conversations yet" body="Website chat and WhatsApp threads appear here when a customer writes in." />
          )}
          <div className="divide-y divide-slate-800 max-h-[640px] overflow-y-auto">
            {rows.map((row) => (
              <button
                key={row.conversation_id}
                type="button"
                onClick={() => setSelectedId(row.conversation_id)}
                className={`w-full text-left px-4 py-3 ${selectedId === row.conversation_id ? 'bg-slate-800' : 'hover:bg-slate-800/60'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm text-white truncate">{titleOf(row)}</p>
                  <StatusBadge status={row.status} />
                </div>
                <p className="text-[11px] uppercase tracking-widest text-slate-500 mt-1">{row.channel}</p>
                <p className="text-xs text-slate-500 mt-1 truncate">{preview(row.last_message)}</p>
              </button>
            ))}
          </div>
          {pagination.pages > 1 && <div className="border-t border-slate-800 p-3"><TablePagination page={pagination.page} pages={pagination.pages} onPageChange={pagination.onPageChange} label={`${((pagination.page - 1) * 9) + 1}–${Math.min(pagination.page * 9, pagination.total)} of ${pagination.total}`} /></div>}
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl flex flex-col min-h-[560px]">
          {!selectedId && (
            <div className="flex-1 flex items-center justify-center">
              <p className="text-sm text-slate-500">Select a conversation to read and reply.</p>
            </div>
          )}
          {selectedId && conversation && (
            <>
              <div className="px-5 py-4 border-b border-slate-800 flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-white">{titleOf(conversation)}</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {conversation.channel} · {conversation.customer_phone || conversation.channel_identifier} · {conversation.mode === 'HUMAN_ACTIVE' ? 'Staff handling' : 'Scripted replies'}
                  </p>
                </div>
                <div className="flex gap-2">
                  {conversation.mode !== 'HUMAN_ACTIVE' ? (
                    <Button variant="ghost" onClick={takeOver} disabled={busy}>Take over</Button>
                  ) : (
                    <Button variant="ghost" onClick={release} disabled={busy}>Return to script</Button>
                  )}
                </div>
              </div>
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
                {messages.map((msg) => (
                  <div key={msg.message_id} className={`max-w-[85%] ${msg.sender_type === 'customer' ? '' : 'ml-auto'}`}>
                    <p className="text-[10px] uppercase tracking-widest text-slate-500 mb-1">{msg.sender_type}</p>
                    <div className={`rounded-2xl px-3.5 py-2.5 text-sm ${
                      msg.sender_type === 'customer'
                        ? 'bg-slate-800 text-slate-100'
                        : msg.sender_type === 'staff'
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-950 border border-slate-800 text-slate-300'
                    }`}>
                      {msg.body}
                    </div>
                  </div>
                ))}
                <div ref={bottomRef} />
              </div>
              <form className="p-4 border-t border-slate-800 space-y-3" onSubmit={send}>
                <Textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Reply as the salon…"
                  rows={3}
                />
                <div className="flex justify-end">
                  <Button type="submit" loading={busy} disabled={!draft.trim()}>Send</Button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
