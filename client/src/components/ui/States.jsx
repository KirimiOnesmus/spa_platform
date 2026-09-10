import { RiLoader4Line, RiInboxLine, RiAlertLine, RiErrorWarningLine, RiCheckboxCircleLine } from 'react-icons/ri'

export function LoadingState({ label = 'Loading…' }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 gap-3" role="status" aria-live="polite">
      <RiLoader4Line className="text-3xl text-indigo-400 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      <p className="text-sm text-slate-500">{label}</p>
    </div>
  )
}

export function EmptyState({ icon: Icon = RiInboxLine, title = 'Nothing here yet.', body, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 gap-4 text-center px-4">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-800 border border-slate-700">
        <Icon className="text-2xl text-slate-500" aria-hidden="true" />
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
      <RiAlertLine className="shrink-0 mt-0.5 text-lg" aria-hidden="true" />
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
      <RiCheckboxCircleLine className="shrink-0 mt-0.5 text-lg" aria-hidden="true" />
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
      <RiErrorWarningLine className="mt-0.5 shrink-0 text-base" aria-hidden="true" />
      <span>{message}</span>
    </p>
  )
}
