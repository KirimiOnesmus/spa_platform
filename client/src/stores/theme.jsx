import { createContext, useContext, useEffect, useState } from 'react'

const ThemeContext = createContext(null)
const STORAGE_KEY = 'theme'
const PREFERENCES = ['light', 'dark', 'dark-cool']

function getStoredPreference() {
  if (typeof window === 'undefined') return 'system'
  const stored = window.localStorage.getItem(STORAGE_KEY)
  if (PREFERENCES.includes(stored)) return stored
  return 'light'
}

function resolveTheme(preference) {
  return PREFERENCES.includes(preference) ? preference : 'light'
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
      root.dataset.theme = resolved
      root.classList.toggle('dark', resolved !== 'light')
      root.style.colorScheme = resolved === 'light' ? 'light' : 'dark'
    }

    apply()
    try {
      window.localStorage.setItem(STORAGE_KEY, preference)
    } catch {
      // Storage can be unavailable — theme still applies for this session.
    }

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
