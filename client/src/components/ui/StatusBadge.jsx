const variants = {
  trial:       'bg-blue-500/10 text-blue-400 border border-blue-500/20',
  active:     'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20',
  inactive:   'bg-slate-700/50 text-slate-400 border border-slate-600/40',
  suspended:  'bg-red-500/10 text-red-400 border border-red-500/20',
  pending:    'bg-amber-500/10 text-amber-400 border border-amber-500/20',
  confirmed:  'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20',
  completed:  'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20',
  cancelled:  'bg-red-500/10 text-red-400 border border-red-500/20',
  published:  'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20',
  draft:      'bg-slate-700/50 text-slate-400 border border-slate-600/40',
  paid:       'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20',
  processing: 'bg-blue-500/10 text-blue-400 border border-blue-500/20',
  dispatched: 'bg-violet-500/10 text-violet-400 border border-violet-500/20',
  delivered:  'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20',
  unverified: 'bg-amber-500/10 text-amber-400 border border-amber-500/20',
  verified:   'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20',
  scheduled:  'bg-blue-500/10 text-blue-400 border border-blue-500/20',
  preparing:  'bg-violet-500/10 text-violet-400 border border-violet-500/20',
  ready_for_pickup: 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20',
  in_transit: 'bg-sky-500/10 text-sky-400 border border-sky-500/20',
  discrepancy_flagged: 'bg-amber-500/10 text-amber-400 border border-amber-500/20',
  refunded:   'bg-slate-700/50 text-slate-400 border border-slate-600/40',
  in_progress:'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20',
  no_show:    'bg-amber-500/10 text-amber-400 border border-amber-500/20',
  quoted:     'bg-blue-500/10 text-blue-400 border border-blue-500/20',
  rejected:   'bg-red-500/10 text-red-400 border border-red-500/20',
  pending_payment: 'bg-amber-500/10 text-amber-400 border border-amber-500/20',
  low:        'bg-amber-500/10 text-amber-400 border border-amber-500/20',
  critical:   'bg-red-500/10 text-red-400 border border-red-500/20',
  ok:         'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20',
  error:      'bg-red-500/10 text-red-400 border border-red-500/20',
  denied:     'bg-amber-500/10 text-amber-400 border border-amber-500/20',
  planner:    'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20',
  llm:        'bg-violet-500/10 text-violet-400 border border-violet-500/20',
  local:      'bg-violet-500/10 text-violet-400 border border-violet-500/20',
  fallback:   'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20',
  handoff_requested: 'bg-amber-500/10 text-amber-400 border border-amber-500/20',
  closed:     'bg-slate-700/50 text-slate-400 border border-slate-600/40',
  auto_closed:'bg-amber-500/10 text-amber-400 border border-amber-500/20',
  edited:     'bg-violet-500/10 text-violet-400 border border-violet-500/20',
  lost:       'bg-red-500/10 text-red-400 border border-red-500/20',
  replaced:   'bg-amber-500/10 text-amber-400 border border-amber-500/20',
  revoked:    'bg-red-500/10 text-red-400 border border-red-500/20',
  free:       'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20',
  busy:       'bg-amber-500/10 text-amber-400 border border-amber-500/20',
}

export default function StatusBadge({ status }) {
  const key = status?.toLowerCase()
  const cls = variants[key] ?? variants.inactive
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium ${cls}`}>
      {String(status || '').replace(/_/g, ' ')}
    </span>
  )
}
