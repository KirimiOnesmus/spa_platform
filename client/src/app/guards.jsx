import { Navigate, useLocation } from 'react-router-dom'
import { useSession } from '../stores/session'
import { getHomeForRole } from '../lib/auth'


export function RequireAuth({ children }) {
  const { user } = useSession()
  const location = useLocation()
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />
  return children
}

export function RequireRole({ roles, children }) {
  const { user } = useSession()
  if (!user || !roles.includes(user.role)) {
    return <Navigate to={getHomeForRole(user?.role)} replace />
  }
  return children
}
