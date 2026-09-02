export default function Modal({ title, eyebrow, children, onClose, wide = false }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-2 overflow-y-auto">
      <div className={`w-full ${wide ? 'max-w-5xl' : 'max-w-xl'} bg-slate-900 border border-slate-700 rounded-2xl my-4`}>
        <div className="px-6 py-5 border-b border-slate-800 flex items-center justify-between">
          <div>
            {eyebrow && <p className="text-xs uppercase tracking-widest text-indigo-400">{eyebrow}</p>}
            <h2 className="text-lg font-bold text-white mt-1">{title}</h2>
          </div>
          <button type="button" onClick={onClose} className="text-slate-500 hover:text-white text-xl" aria-label="Close">
            ×
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  )
}
