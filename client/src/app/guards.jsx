import { Navigate, useLocation } from 'react-router-dom'
import { useSession } from '../stores/session'
import { getHomeForRole } from '../lib/auth'
import { LoadingState } from '../components/ui/States'

// While the session is being restored from the stored refresh token, `user` is
// still null. Redirecting during that window bounces a signed-in user to /login
// on every hard reload, so hold the route instead.
export function RequireAuth({ children }) {
  const { user, loading } = useSession()
  const location = useLocation()

  if (loading) return <LoadingState label="Restoring your session" />
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />
  return children
}

export function RequireRole({ roles, children }) {
  const { user, loading } = useSession()

  if (loading) return <LoadingState label="Restoring your session" />
  if (!user || !roles.includes(user.role)) {
    return <Navigate to={getHomeForRole(user?.role)} replace />
  }
  return children
}

// Users provisioned with a temporary password must not reach the rest of the app
// by typing a URL directly.
export function RequirePasswordChanged({ children }) {
  const { user } = useSession()

  if (user?.mustChangePassword) {
    return <Navigate to="/change-password" replace />
  }
  return children
}
