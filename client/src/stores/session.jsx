import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import {
  authApi,
  setTokens,
  clearTokens,
  getRefreshToken,
  restoreAccessToken,
  setUnauthenticatedHandler,
} from '../lib/api'

export const SessionContext = createContext(null)

export function useSession() {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('useSession must be used inside SessionProvider')
  return ctx
}

const ROLE_MAP = {
  system_admin: 'SYSTEM_ADMIN',
  owner: 'OWNER',
  manager: 'MANAGER',
  dispatch_officer: 'DISPATCH',
  staff: 'STAFF',
}

function normaliseRole(role) {
  return ROLE_MAP[role] ?? role
}

function normaliseUser(raw, tenantName = null) {
  return {
    id: raw.userId,
    name: raw.name,
    email: raw.email,
    role: normaliseRole(raw.role),
    totpEnabled: raw.totpEnabled ?? false,
    mustChangePassword: raw.mustChangePassword ?? false,
    tenant: raw.tenantId
      ? { id: raw.tenantId, name: tenantName ?? raw.tenantName ?? raw.tenantId }
      : null,
    branchScope: raw.branchScope ?? null,
  }
}

const MFA_STORAGE_KEY = 'spa.mfaPending'

function readMfaPending() {
  try {
    const raw = sessionStorage.getItem(MFA_STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function writeMfaPending(value) {
  try {
    if (value) sessionStorage.setItem(MFA_STORAGE_KEY, JSON.stringify(value))
    else sessionStorage.removeItem(MFA_STORAGE_KEY)
  } catch {}
}

export function SessionProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [mfaPending, setMfaPendingState] = useState(readMfaPending)

  const handleUnauthenticated = useCallback(() => {
    setUser(null)
  }, [])

  useEffect(() => {
    setUnauthenticatedHandler(handleUnauthenticated)
  }, [handleUnauthenticated])

  useEffect(() => {
    let cancelled = false

    async function restore() {
      try {
        if (!getRefreshToken()) return
        const refreshed = await restoreAccessToken()
        if (!refreshed) return
        const rawUser = await authApi.me()
        if (!cancelled) setUser(normaliseUser(rawUser))
      } catch {
        clearTokens()
        if (!cancelled) setUser(null)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    restore()
    return () => { cancelled = true }
  }, [])

  async function login(email, password) {
    setLoading(true)
    try {
      const data = await authApi.login(email, password)

      if (data.mfaRequired) {
        const pending = { mfaPendingToken: data.mfaPendingToken }
        writeMfaPending(pending)
        setMfaPendingState(pending)
        return { mfaRequired: true }
      }

      setTokens({ accessToken: data.accessToken, refreshToken: data.refreshToken })
      writeMfaPending(null)
      setMfaPendingState(null)

      const normalised = normaliseUser(data.user)
      setUser(normalised)
      return normalised
    } finally {
      setLoading(false)
    }
  }

  async function verifyMfa(code) {
    const pending = mfaPending ?? readMfaPending()
    if (!pending?.mfaPendingToken) throw new Error('MFA session expired. Please sign in again.')

    setLoading(true)
    try {
      const data = await authApi.verifyMfa(pending.mfaPendingToken, code)
      setTokens({ accessToken: data.accessToken, refreshToken: data.refreshToken })
      writeMfaPending(null)
      setMfaPendingState(null)
      const normalised = normaliseUser(data.user)
      setUser(normalised)
      return normalised
    } finally {
      setLoading(false)
    }
  }

  function cancelMfa() {
    writeMfaPending(null)
    setMfaPendingState(null)
  }

  async function logout() {
    const refreshToken = getRefreshToken()
    try {
      if (refreshToken) await authApi.logout(refreshToken).catch(() => {})
    } finally {
      clearTokens()
      writeMfaPending(null)
      setMfaPendingState(null)
      setUser(null)
    }
  }

  return (
    <SessionContext.Provider value={{
      user,
      login,
      verifyMfa,
      cancelMfa,
      mfaPending,
      logout,
      loading,
    }}>
      {children}
    </SessionContext.Provider>
  )
}
