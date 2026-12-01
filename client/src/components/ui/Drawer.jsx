import { useEffect } from 'react'
import { X } from 'lucide-react'

export default function Drawer({ title, eyebrow, children, onClose }) {
  useEffect(() => {
    function onKey(event) {
      if (event.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40"
      role="presentation"
      onClick={(event) => { if (event.target === event.currentTarget) onClose?.() }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-drawer-title"
        className="flex h-full w-full max-w-lg flex-col border-l border-slate-700 bg-slate-900"
      >
        <header className="flex min-h-20 items-center justify-between gap-4 border-b border-slate-800 px-5 py-4">
          <div>
            {eyebrow && <p className="text-[10px] font-semibold uppercase tracking-[.16em] text-slate-500">{eyebrow}</p>}
            <h2 id="booking-drawer-title" className="mt-1 font-display text-2xl font-semibold text-white">{title}</h2>
          </div>
          <button type="button" onClick={onClose} className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-slate-700 text-slate-400 hover:bg-slate-800 hover:text-white" aria-label="Close booking form">
            <X size={19} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">{children}</div>
      </section>
    </div>
  )
}
