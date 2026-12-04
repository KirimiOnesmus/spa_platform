import { useEffect } from 'react'
import { X } from 'lucide-react'

export default function Modal({ title, eyebrow, children, onClose, wide = false }) {
  useEffect(() => {
    function onKey(event) {
      if (event.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose?.()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className={`flex max-h-[70vh] w-full flex-col overflow-hidden ${wide ? 'max-w-5xl' : 'max-w-xl'} bg-slate-900 border border-slate-700 rounded-2xl shadow-sm`}
      >
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-800 px-5 py-4">
          <div>
            {eyebrow && <p className="text-xs font-medium uppercase tracking-widest text-indigo-400">{eyebrow}</p>}
            <h2 id="modal-title" className="text-lg font-semibold tracking-tight text-white mt-1">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-800 hover:text-white"
            aria-label="Close"
          >
            <X className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
      </div>
    </div>
  )
}
