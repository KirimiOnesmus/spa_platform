import { LoaderCircle } from 'lucide-react'

const variants = {
  primary:
    'bg-indigo-600 text-[#fff] border border-indigo-500 hover:bg-indigo-500 active:bg-indigo-700',
  secondary:
    'bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700 active:bg-slate-800',
  danger:
    'bg-red-600 text-[#fff] border border-red-500 hover:bg-red-500 active:bg-red-700',
  ghost:
    'text-indigo-400 border border-transparent hover:text-indigo-300 hover:bg-indigo-500/10 active:bg-indigo-500/15',
}

const sizes = {
  sm: 'min-h-11 px-3 text-sm rounded-xl',
  md: 'min-h-11 px-4 text-sm rounded-xl',
  lg: 'min-h-12 px-5 text-sm rounded-xl',
}

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  loadingText,
  icon: Icon,
  className = '',
  ...props
}) {
  const label = loading && loadingText ? loadingText : children

  return (
    <button
      {...props}
      aria-busy={loading || undefined}
      disabled={loading || props.disabled}
      className={`
        inline-flex items-center justify-center gap-2 font-semibold
        transition-colors duration-150
        focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]
        disabled:opacity-45 disabled:grayscale-[0.2] disabled:pointer-events-none
        ${variants[variant]} ${sizes[size]} ${className}
      `}
    >
      {loading ? (
        <LoaderCircle className="animate-spin motion-reduce:animate-none h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
      ) : (
        Icon && <Icon className="text-base shrink-0" aria-hidden="true" />
      )}
      {label}
    </button>
  )
}
