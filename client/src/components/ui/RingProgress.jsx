export function RingGradientDefs() {
  return null
}

export default function RingProgress({
  value = 0,
  size = 56,
  strokeWidth = 6,
  trackClassName = 'text-slate-700/50',
  children,
}) {
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const pct = Math.min(Math.max(value, 0), 100)
  const offset = circumference - (pct / 100) * circumference

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" role="img" aria-label={`${pct}%`}>
        <circle
          cx={size / 2} cy={size / 2} r={radius}
          strokeWidth={strokeWidth} fill="none" stroke="currentColor"
          className={trackClassName}
        />
        <circle
          cx={size / 2} cy={size / 2} r={radius}
          strokeWidth={strokeWidth} fill="none"
          stroke="currentColor"
          className="text-indigo-400"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.9s cubic-bezier(0.16,1,0.3,1)' }}
        />
      </svg>
      {children && (
        <div className="absolute inset-0 flex items-center justify-center">
          {children}
        </div>
      )}
    </div>
  )
}
