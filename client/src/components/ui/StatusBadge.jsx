import {
  RiAlertLine,
  RiCheckboxCircleLine,
  RiCloseCircleLine,
  RiErrorWarningLine,
  RiLoader4Line,
  RiPauseCircleLine,
  RiTimeLine,
} from 'react-icons/ri'

const SUCCESS = 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
const DANGER = 'bg-red-500/10 text-red-400 border border-red-500/20'
const WARN = 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
const INFO = 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20'
const MUTED = 'bg-slate-700/50 text-slate-400 border border-slate-600/40'
const BLUE = 'bg-blue-500/10 text-blue-400 border border-blue-500/20'
const VIOLET = 'bg-violet-500/10 text-violet-400 border border-violet-500/20'
const SKY = 'bg-sky-500/10 text-sky-400 border border-sky-500/20'

const variants = {
  trial: BLUE,
  active: SUCCESS,
  inactive: MUTED,
  suspended: DANGER,
  pending: WARN,
  confirmed: INFO,
  completed: SUCCESS,
  cancelled: DANGER,
  published: SUCCESS,
  draft: MUTED,
  paid: SUCCESS,
  processing: BLUE,
  dispatched: VIOLET,
  delivered: SUCCESS,
  unverified: WARN,
  verified: SUCCESS,
  scheduled: BLUE,
  preparing: VIOLET,
  ready_for_pickup: INFO,
  in_transit: SKY,
  discrepancy_flagged: WARN,
  refunded: MUTED,
  in_progress: INFO,
  no_show: WARN,
  quoted: BLUE,
  rejected: DANGER,
  pending_payment: WARN,
  low: WARN,
  critical: DANGER,
  ok: SUCCESS,
  error: DANGER,
  denied: WARN,
  planner: INFO,
  llm: VIOLET,
  local: VIOLET,
  fallback: INFO,
  handoff_requested: WARN,
  closed: MUTED,
  auto_closed: WARN,
  edited: VIOLET,
  lost: DANGER,
  replaced: WARN,
  revoked: DANGER,
  free: SUCCESS,
  busy: WARN,
  failure: DANGER,
  success: SUCCESS,
  open: INFO,
}

const ICONS = {
  active: RiCheckboxCircleLine,
  completed: RiCheckboxCircleLine,
  paid: RiCheckboxCircleLine,
  delivered: RiCheckboxCircleLine,
  verified: RiCheckboxCircleLine,
  published: RiCheckboxCircleLine,
  ok: RiCheckboxCircleLine,
  success: RiCheckboxCircleLine,
  free: RiCheckboxCircleLine,
  confirmed: RiCheckboxCircleLine,

  cancelled: RiCloseCircleLine,
  suspended: RiCloseCircleLine,
  rejected: RiCloseCircleLine,
  revoked: RiCloseCircleLine,
  lost: RiCloseCircleLine,
  critical: RiCloseCircleLine,
  error: RiCloseCircleLine,
  failure: RiCloseCircleLine,

  pending: RiTimeLine,
  scheduled: RiTimeLine,
  pending_payment: RiTimeLine,
  trial: RiTimeLine,
  processing: RiLoader4Line,
  preparing: RiLoader4Line,
  in_progress: RiLoader4Line,
  in_transit: RiLoader4Line,
  open: RiTimeLine,

  inactive: RiPauseCircleLine,
  draft: RiPauseCircleLine,
  closed: RiPauseCircleLine,
  refunded: RiPauseCircleLine,

  low: RiAlertLine,
  warning: RiAlertLine,
  unverified: RiAlertLine,
  no_show: RiAlertLine,
  discrepancy_flagged: RiAlertLine,
  handoff_requested: RiAlertLine,
  denied: RiErrorWarningLine,
  busy: RiAlertLine,
  auto_closed: RiAlertLine,
  replaced: RiAlertLine,
}

export default function StatusBadge({ status }) {
  const key = String(status || '').toLowerCase()
  const cls = variants[key] ?? MUTED
  const Icon = ICONS[key] ?? null
  const label = String(status || '').replace(/_/g, ' ')

  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium capitalize ${cls}`}>
      {Icon ? <Icon className="text-sm shrink-0" aria-hidden="true" /> : null}
      <span>{label || '—'}</span>
    </span>
  )
}
