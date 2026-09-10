import { RiComputerLine, RiMoonLine, RiSunLine } from 'react-icons/ri'
import { useTheme } from '../../stores/theme'

const NEXT = {
  light: { icon: RiMoonLine, label: 'Switch to dark theme' },
  dark: { icon: RiComputerLine, label: 'Use system theme' },
  system: { icon: RiSunLine, label: 'Switch to light theme' },
}

const CURRENT = {
  light: RiSunLine,
  dark: RiMoonLine,
  system: RiComputerLine,
}

export default function ThemeToggle({ className = '' }) {
  const { preference, cycleTheme } = useTheme()
  const mode = NEXT[preference] ?? NEXT.system
  const Icon = CURRENT[preference] ?? RiComputerLine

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
      <Icon className="text-base" aria-hidden="true" />
    </button>
  )
}
