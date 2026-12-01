import { AlertTriangle, CircleAlert, CircleCheck, Inbox, LoaderCircle } from 'lucide-react'

export function LoadingState({ label = 'Loading…' }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 gap-3" role="status" aria-live="polite">
      <LoaderCircle className="h-7 w-7 text-indigo-400 animate-spin motion-reduce:animate-none" strokeWidth={1.5} aria-hidden="true" />
      <p className="text-sm text-slate-500">{label}</p>
    </div>
  )
}

export function EmptyState({ icon: Icon = Inbox, title = 'Nothing here yet.', body, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 gap-4 text-center px-4">
      <div className="workspace-empty-icon">
        <Icon className="h-5 w-5 text-slate-500" strokeWidth={1.5} aria-hidden="true" />
      </div>
      <div>
        <p className="font-semibold text-slate-300">{title}</p>
        {body && <p className="text-sm text-slate-500 mt-1 max-w-xs">{body}</p>}
      </div>
      {action}
    </div>
  )
}

export function ErrorState({ message = 'Something went wrong. Try again.', action }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-xl px-4 py-3.5 feedback-error">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-sm text-red-300">{message}</p>
        {action ? <div className="mt-3">{action}</div> : null}
      </div>
    </div>
  )
}

export function SuccessState({ message = 'Your changes have been saved.', action }) {
  return (
    <div role="status" className="flex items-start gap-3 rounded-xl px-4 py-3.5 feedback-success">
      <CircleCheck className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-sm text-emerald-300">{message}</p>
        {action ? <div className="mt-3">{action}</div> : null}
      </div>
    </div>
  )
}

export function FieldError({ message }) {
  if (!message) return null
  return (
    <p role="alert" className="flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm feedback-error">
      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
      <span>{message}</span>
    </p>
  )
}
