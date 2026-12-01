import { Contrast, Moon, Sun } from 'lucide-react'
import { useTheme } from '../../stores/theme'

const NEXT = {
  light: { label: 'Switch to warm dark theme' },
  dark: { label: 'Switch to cool dark theme' },
  'dark-cool': { label: 'Switch to light theme' },
}

const CURRENT = {
  light: Sun,
  dark: Moon,
  'dark-cool': Contrast,
}

export default function ThemeToggle({ className = '' }) {
  const { preference, cycleTheme } = useTheme()
  const mode = NEXT[preference] ?? NEXT.light
  const Icon = CURRENT[preference] ?? Sun

  return (
    <button
      type="button"
      onClick={cycleTheme}
      aria-label={mode.label}
      title={mode.label}
      className={`
        relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl
        text-slate-400 hover:text-slate-200 hover:bg-slate-800
        transition-colors
        ${className}
      `}
    >
        <Icon size={17} strokeWidth={1.5} aria-hidden="true" />
    </button>
  )
}
