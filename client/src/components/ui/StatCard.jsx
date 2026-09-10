export default function StatCard({ label, value, sub, icon: Icon, accent = 'indigo', trend }) {
  const accentMap = {
    indigo:  { icon: 'text-indigo-400 bg-indigo-500/10',  trend: 'text-indigo-400' },
    emerald: { icon: 'text-emerald-400 bg-emerald-500/10', trend: 'text-emerald-400' },
    violet:  { icon: 'text-violet-400 bg-violet-500/10',  trend: 'text-violet-400' },
    amber:   { icon: 'text-amber-400 bg-amber-500/10',   trend: 'text-amber-400' },
    rose:    { icon: 'text-rose-400 bg-rose-500/10',    trend: 'text-rose-400' },
  }
  const a = accentMap[accent] ?? accentMap.indigo

  return (
    <div className="dashboard-card p-5">
      <div className="flex items-start justify-between mb-3">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        {Icon && (
          <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${a.icon}`}>
            <Icon className="text-sm" aria-hidden="true" />
          </div>
        )}
      </div>
      <p className="text-2xl font-semibold tracking-tight text-white">{value}</p>
      <div className="flex items-center gap-2 mt-1">
        <p className="text-sm text-slate-500">{sub}</p>
        {trend && <span className={`text-sm font-medium ${a.trend}`}>{trend}</span>}
      </div>
    </div>
  )
}
