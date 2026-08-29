import { RiMoonLine, RiSunLine } from 'react-icons/ri'
import { useTheme } from '../../stores/theme'

export default function ThemeToggle({ className = '' }) {
  const { theme, toggleTheme } = useTheme()
  const isDark = theme === 'dark'

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      aria-pressed={isDark}
      title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      className={`
        relative w-9 h-9 rounded-lg flex items-center justify-center shrink-0
        text-slate-400 hover:text-slate-200 hover:bg-slate-800
        transition-colors
        ${className}
      `}
    >
      {isDark ? <RiSunLine className="text-base" /> : <RiMoonLine className="text-base" />}
    </button>
  )
}
