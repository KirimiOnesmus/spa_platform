import { createContext, useContext, useEffect, useState } from 'react'

const ThemeContext = createContext(null)
const STORAGE_KEY = 'theme'
const PREFERENCES = ['light', 'dark', 'system']

function getStoredPreference() {
  if (typeof window === 'undefined') return 'system'
  const stored = window.localStorage.getItem(STORAGE_KEY)
  if (PREFERENCES.includes(stored)) return stored
  return 'system'
}

function resolveTheme(preference) {
  if (preference === 'light' || preference === 'dark') return preference
  if (typeof window === 'undefined') return 'dark'
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider')
  return ctx
}

export function ThemeProvider({ children }) {
  const [preference, setPreference] = useState(getStoredPreference)
  const [theme, setResolvedTheme] = useState(() => resolveTheme(getStoredPreference()))

  useEffect(() => {
    function apply() {
      const resolved = resolveTheme(preference)
      setResolvedTheme(resolved)
      const root = document.documentElement
      root.classList.toggle('dark', resolved === 'dark')
      root.style.colorScheme = resolved
    }

    apply()
    try {
      window.localStorage.setItem(STORAGE_KEY, preference)
    } catch {
      // Storage can be unavailable — theme still applies for this session.
    }

    if (preference !== 'system' || !window.matchMedia) return undefined
    const media = window.matchMedia('(prefers-color-scheme: light)')
    const onChange = () => apply()
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [preference])

  function cycleTheme() {
    setPreference((current) => {
      const index = PREFERENCES.indexOf(current)
      return PREFERENCES[(index + 1) % PREFERENCES.length]
    })
  }

  return (
    <ThemeContext.Provider
      value={{
        theme,
        preference,
        setTheme: setPreference,
        cycleTheme,
        toggleTheme: cycleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  )
}
