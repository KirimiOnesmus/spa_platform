import { useRef, useState } from 'react'
import Button from './Button'
import { readCoverImage } from '../../lib/owner'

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

export function CoverImageField({
  value,
  onChange,
  onError,
  label = 'Website image',
  hint = 'Shown on the public catalogue. Remove a placeholder, then choose a replacement.',
}) {
  const inputRef = useRef(null)
  const [inputKey, setInputKey] = useState(0)

  async function onFile(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      onChange(await readCoverImage(file))
    } catch {
      onError?.('Could not read that image')
    }
  }

  function remove() {
    onChange('')
    setInputKey((key) => key + 1)
    if (inputRef.current) inputRef.current.value = ''
  }

  return (
    <FormField label={label} hint={hint}>
      <input key={inputKey} ref={inputRef} type="file" accept="image/*" onChange={onFile} />
      {value ? (
        <div className="mt-2 flex flex-wrap items-end gap-3">
          <img src={value} alt="" className="h-24 w-40 rounded-xl object-cover border border-slate-800" />
          <Button type="button" variant="ghost" size="sm" onClick={remove}>Remove image</Button>
        </div>
      ) : (
        <p className="mt-2 text-xs text-slate-500">No image. Choose a file to add one.</p>
      )}
    </FormField>
  )
}

