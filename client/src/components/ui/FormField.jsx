import { Children, cloneElement, isValidElement, useId, useRef, useState } from 'react'
import { CircleAlert, CircleCheck } from 'lucide-react'
import Button from './Button'
import { readCoverImage } from '../../lib/owner'

const inputCls = `
  w-full min-h-11 px-3.5 py-2 rounded-xl
  bg-slate-900/60 border border-slate-700
  text-slate-200 text-sm placeholder:text-slate-600
  focus:border-transparent focus:ring-1 focus:ring-indigo-500/20
  outline-none transition-colors
`

export function FormField({ label, required, error, success, hint, children, htmlFor }) {
  const generatedId = useId()
  const fieldId = htmlFor ?? generatedId
  const describedBy = error
    ? `${fieldId}-error`
    : success
      ? `${fieldId}-success`
      : hint
        ? `${fieldId}-hint`
        : undefined

  const content = Children.map(children, (child, index) => {
    if (index === 0 && isValidElement(child) && !child.props.id) {
      return cloneElement(child, {
        id: fieldId,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': describedBy,
        className: [
          child.props.className || '',
          error ? 'border-red-500/60 focus:border-transparent focus:ring-red-500/20' : '',
          !error && success ? 'border-emerald-500/50 focus:border-transparent focus:ring-emerald-500/20' : '',
        ].filter(Boolean).join(' '),
      })
    }
    return child
  })

  return (
    <div className="flex flex-col gap-2">
      {label && (
        <label htmlFor={fieldId} className="text-sm font-medium text-slate-400">
          {label}
          {required && (
            <span className="text-red-400 ml-0.5" aria-hidden="true">*</span>
          )}
        </label>
      )}
      {content}
      {hint && !error && !success && (
        <p id={`${fieldId}-hint`} className="text-sm text-slate-600">{hint}</p>
      )}
      {success && !error && (
        <p
          id={`${fieldId}-success`}
          className="flex items-start gap-1.5 text-sm text-emerald-400"
        >
          <CircleCheck className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          <span>{success}</span>
        </p>
      )}
      {error && (
        <p
          id={`${fieldId}-error`}
          role="alert"
          className="flex items-start gap-1.5 text-sm text-red-400"
        >
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  )
}

export function Input({ className = '', ...props }) {
  return <input {...props} className={`${inputCls} ${className}`} />
}

export function Select({ children, className = '', ...props }) {
  return (
    <select {...props} className={`${inputCls} ${className}`}>
      {children}
    </select>
  )
}

export function Textarea({ className = '', ...props }) {
  return (
    <textarea
      {...props}
      rows={props.rows ?? 3}
      className={`${inputCls} min-h-24 resize-none ${className}`}
    />
  )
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
      <input
        key={inputKey}
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={onFile}
        className="min-h-11 text-sm text-slate-400 file:mr-3 file:min-h-11 file:rounded-xl file:border-0 file:bg-slate-800 file:px-4 file:text-sm file:font-medium file:text-slate-200"
      />
      {value ? (
        <div className="mt-2 flex flex-wrap items-end gap-3">
          <img src={value} alt="" className="h-24 w-40 rounded-xl object-cover border border-slate-800" />
          <Button type="button" variant="ghost" size="sm" onClick={remove}>Remove image</Button>
        </div>
      ) : (
        <p className="mt-2 text-sm text-slate-500">No image. Choose a file to add one.</p>
      )}
    </FormField>
  )
}
