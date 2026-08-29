const inputCls = `
  w-full px-3.5 py-2.5 rounded-xl
  bg-slate-900/60 border border-slate-700
  text-slate-200 text-sm placeholder:text-slate-600
  focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10
  outline-none transition-all focus:border-0
`

export function FormField({ label, required, error, hint, children }) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">
          {label}{required && <span className="text-red-400 ml-0.5">*</span>}
        </label>
      )}
      {children}
      {hint && !error && <p className="text-xs text-slate-600">{hint}</p>}
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  )
}

export function Input({ ...props }) {
  return <input {...props} className={`${inputCls} ${props.className ?? ''}`} />
}

export function Select({ children, ...props }) {
  return (
    <select {...props} className={`${inputCls} ${props.className ?? ''}`}>
      {children}
    </select>
  )
}

export function Textarea({ ...props }) {
  return <textarea {...props} rows={props.rows ?? 3} className={`${inputCls} resize-none ${props.className ?? ''}`} />
}
