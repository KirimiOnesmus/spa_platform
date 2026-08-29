export default function StatCard({ label, value, sub, icon: Icon, accent = 'indigo', trend }) {
  const accentMap = {
    indigo:  { ring: 'ring-indigo-500/20',  icon: 'text-indigo-400 bg-indigo-500/10',  trend: 'text-indigo-400' },
    emerald: { ring: 'ring-emerald-500/20', icon: 'text-emerald-400 bg-emerald-500/10', trend: 'text-emerald-400' },
    violet:  { ring: 'ring-violet-500/20',  icon: 'text-violet-400 bg-violet-500/10',  trend: 'text-violet-400' },
    amber:   { ring: 'ring-amber-500/20',   icon: 'text-amber-400 bg-amber-500/10',   trend: 'text-amber-400' },
    rose:    { ring: 'ring-rose-500/20',    icon: 'text-rose-400 bg-rose-500/10',    trend: 'text-rose-400' },
  }
  const a = accentMap[accent] ?? accentMap.indigo

  return (
    <div className={`bg-slate-900 border border-slate-800 rounded-2xl p-5 ring-1 ${a.ring}`}>
      <div className="flex items-start justify-between mb-3">
        <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">{label}</p>
        {Icon && (
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${a.icon}`}>
            <Icon className="text-sm" />
          </div>
        )}
      </div>
      <p className="text-2xl font-bold text-white tracking-tight">{value}</p>
      <div className="flex items-center gap-2 mt-1">
        <p className="text-xs text-slate-500">{sub}</p>
        {trend && <span className={`text-xs font-medium ${a.trend}`}>{trend}</span>}
      </div>
    </div>
  )
}
