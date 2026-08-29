const PALETTE = [
  'bg-indigo-500/25 text-indigo-300 border-indigo-400/30',
  'bg-rose-500/25 text-rose-300 border-rose-400/30',
  'bg-amber-500/25 text-amber-300 border-amber-400/30',
  'bg-emerald-500/25 text-emerald-300 border-emerald-400/30',
]

function initials(name = '') {
  return name.trim().split(/\s+/).map(p => p[0]).slice(0, 2).join('').toUpperCase()
}

export default function AvatarStack({ names = [], max = 4, size = 28 }) {
  const shown = names.slice(0, max)
  const extra = names.length - shown.length
  const dim = { width: size, height: size, fontSize: Math.max(10, size * 0.36) }

  return (
    <div className="flex items-center -space-x-2.5">
      {shown.map((n, i) => (
        <div
          key={`${n}-${i}`}
          title={n}
          style={dim}
          className={`rounded-full border-2 border-slate-950 flex items-center justify-center font-bold ${PALETTE[i % PALETTE.length]}`}
        >
          {initials(n)}
        </div>
      ))}
      {extra > 0 && (
        <div
          style={dim}
          className="rounded-full border-2 border-slate-950 bg-slate-800 text-slate-400 flex items-center justify-center font-bold"
        >
          +{extra}
        </div>
      )}
    </div>
  )
}
