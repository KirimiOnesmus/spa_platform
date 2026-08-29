import { RiLoader4Line, RiInboxLine, RiAlertLine } from 'react-icons/ri'

export function LoadingState({ label = 'Loading…' }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 gap-3">
      <RiLoader4Line className="text-3xl text-indigo-400 animate-spin" />
      <p className="text-sm text-slate-500">{label}</p>
    </div>
  )
}

export function EmptyState({ icon: Icon = RiInboxLine, title = 'Nothing here yet.', body, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 gap-3 text-center px-4">
      <div className="w-12 h-12 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center">
        <Icon className="text-2xl text-slate-600" />
      </div>
      <div>
        <p className="font-semibold text-slate-300">{title}</p>
        {body && <p className="text-sm text-slate-600 mt-1 max-w-xs">{body}</p>}
      </div>
      {action}
    </div>
  )
}

export function ErrorState({ message = 'Something went wrong. Try again.' }) {
  return (
    <div className="mx-5 my-4 flex items-start gap-3 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3.5">
      <RiAlertLine className="text-red-400 shrink-0 mt-0.5" />
      <p className="text-sm text-red-300">{message}</p>
    </div>
  )
}
