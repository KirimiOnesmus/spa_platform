import { RiLoader4Line } from 'react-icons/ri'

const variants = {
  primary:   'bg-indigo-600 hover:bg-indigo-500 text-[#fff] border border-indigo-500',
  secondary: 'bg-slate-700/60 hover:bg-slate-700 text-slate-200 border border-slate-600',
  danger:    'bg-red-600/80 hover:bg-red-600 text-[#fff] border border-red-500',
  ghost:     'text-indigo-400 hover:text-indigo-300 hover:bg-indigo-500/10 border border-transparent',
}

const sizes = {
  sm:  'px-3 py-1.5 text-xs rounded-lg',
  md:  'px-4 py-2 text-sm rounded-xl',
  lg:  'px-5 py-2.5 text-sm rounded-xl',
}

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  icon: Icon,
  className = '',
  ...props
}) {
  return (
    <button
      {...props}
      disabled={loading || props.disabled}
      className={`
        inline-flex items-center justify-center gap-2 font-semibold transition-colors
        disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer
        ${variants[variant]} ${sizes[size]} ${className}
      `}
    >
      {loading
        ? <RiLoader4Line className="animate-spin text-base shrink-0" />
        : Icon && <Icon className="text-base shrink-0" />
      }
      {children}
    </button>
  )
}
