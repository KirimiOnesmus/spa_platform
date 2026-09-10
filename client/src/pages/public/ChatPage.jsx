import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import Button from '../../components/ui/Button'
import { FormField, Input, Textarea } from '../../components/ui/FormField'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { ApiError, publicApi } from '../../lib/api'
import { splitLinkified, checkoutHrefFromText } from '../../lib/linkify'

function storageKey(slug) {
  return `spa.chat.${slug}`
}

export default function ChatPage() {
  const { slug } = useParams()
  const [salon, setSalon] = useState(null)
  const [sessionToken, setSessionToken] = useState(null)
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [started, setStarted] = useState(false)
  const bottomRef = useRef(null)

  const loadInfo = useCallback(async () => {
    try {
      const info = await publicApi.chatInfo(slug)
      setSalon(info)
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'This salon chat is not available')
    }
  }, [slug])

  useEffect(() => { loadInfo() }, [loadInfo])

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(storageKey(slug))
      if (stored) setSessionToken(stored)
    } catch {
      // ignore
    }
  }, [slug])

  const refreshMessages = useCallback(async (token) => {
    if (!token) return
    try {
      const data = await publicApi.chatMessages(slug, token)
      setMessages(data.messages || [])
      setStarted(true)
      setError(null)
    } catch {
      setSessionToken(null)
      setStarted(false)
      try { window.localStorage.removeItem(storageKey(slug)) } catch { /* ignore */ }
    }
  }, [slug])

  useEffect(() => {
    if (!sessionToken) return undefined
    refreshMessages(sessionToken)
    const timer = setInterval(() => refreshMessages(sessionToken), 3000)
    return () => clearInterval(timer)
  }, [sessionToken, refreshMessages])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' })
  }, [messages.length])

  async function start(event) {
    event.preventDefault()
    setBusy(true)
    try {
      const data = await publicApi.startChat(slug, {
        name: name || undefined,
        phone: phone || undefined,
      })
      setSessionToken(data.sessionToken)
      setMessages(data.messages || [])
      setStarted(true)
      try { window.localStorage.setItem(storageKey(slug), data.sessionToken) } catch { /* ignore */ }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not start chat')
    } finally {
      setBusy(false)
    }
  }

  async function send(event) {
    event.preventDefault()
    if (!sessionToken || !draft.trim()) return
    setBusy(true)
    try {
      const data = await publicApi.sendChat(slug, sessionToken, { body: draft.trim() })
      setMessages(data.messages || [])
      setDraft('')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send the message')
    } finally {
      setBusy(false)
    }
  }

  if (!salon && !error) return <LoadingState label="Loading salon chat…" />

  const primary = salon?.primaryColor || '#4c1d95'
  const secondary = salon?.secondaryColor || '#c9a227'

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex justify-center px-4 py-8">
      <div className="w-full max-w-lg space-y-4">
        <div className="rounded-2xl overflow-hidden border border-slate-800">
          <div className="px-5 py-4 flex items-start justify-between gap-3" style={{ background: primary, color: secondary }}>
            <div>
              <p className="text-xs tracking-[0.2em] font-semibold">{salon?.name || 'SALON'}</p>
              <p className="text-sm mt-1 opacity-90">Chat with the salon</p>
            </div>
            {started && (
              <button
                type="button"
                className="inline-flex min-h-11 items-center text-sm font-semibold opacity-90 hover:opacity-100 underline underline-offset-2"
                onClick={() => {
                  setSessionToken(null)
                  setMessages([])
                  setStarted(false)
                  try { window.localStorage.removeItem(storageKey(slug)) } catch { /* ignore */ }
                }}
              >
                New chat
              </button>
            )}
          </div>
          <div className="bg-slate-900 p-5 space-y-4">
            {error && <ErrorState message={error} />}
            {!started && (
              <form className="space-y-4" onSubmit={start}>
                <p className="text-sm text-slate-400">
                  This chat is stored with the salon. Bookings are only confirmed after they are recorded and paid.
                </p>
                <FormField label="Your name">
                  <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Optional" />
                </FormField>
                <FormField label="Phone" hint="Optional. Used to match your customer record.">
                  <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="07xx" />
                </FormField>
                <Button type="submit" loading={busy}>Start chat</Button>
              </form>
            )}
            {started && (
              <>
                <div className="space-y-3 max-h-[420px] overflow-y-auto">
                  {messages.map((msg) => (
                    <div key={msg.message_id} className={msg.sender_type === 'customer' ? 'text-right' : ''}>
                      <div className={`inline-block max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap ${
                        msg.sender_type === 'customer'
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-800 text-slate-100'
                      }`}>
                        {splitLinkified(msg.body).map((part, index) => (
                          part.type === 'link' ? (
                            <a
                              key={`${msg.message_id}-${index}`}
                              href={part.href}
                              target="_blank"
                              rel="noreferrer"
                              className="underline underline-offset-2 break-all"
                            >
                              {part.value}
                            </a>
                          ) : (
                            <span key={`${msg.message_id}-${index}`}>{part.value}</span>
                          )
                        ))}
                      </div>
                      {msg.sender_type !== 'customer' && checkoutHrefFromText(msg.body) && (
                        <div className="mt-2">
                          <a
                            href={checkoutHrefFromText(msg.body)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex rounded-full bg-indigo-600 px-3 py-1 text-xs font-semibold text-white"
                          >
                            Pay now
                          </a>
                        </div>
                      )}
                    </div>
                  ))}
                  <div ref={bottomRef} />
                </div>
                <form className="space-y-3" onSubmit={send}>
                  <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Write a message…" rows={3} />
                  <div className="flex justify-end">
                    <Button type="submit" loading={busy} disabled={!draft.trim()}>Send</Button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
