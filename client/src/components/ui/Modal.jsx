import { useEffect } from 'react'
import { RiCloseLine } from 'react-icons/ri'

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
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose?.()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className={`w-full ${wide ? 'max-w-5xl' : 'max-w-xl'} bg-slate-900 border border-slate-700 rounded-2xl my-4 shadow-lg`}
      >
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-4">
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
            <RiCloseLine className="text-xl" aria-hidden="true" />
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  )
}
