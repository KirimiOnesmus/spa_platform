import { Link, useLocation } from 'react-router-dom'
import { RiCompass3Line } from 'react-icons/ri'
import { useSession } from '../stores/session'
import { getHomeForRole } from '../lib/auth'

export default function NotFoundPage() {
  const { user } = useSession()
  const location = useLocation()
  const destination = user ? getHomeForRole(user.role) : '/login'

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center px-4">
      <div className="w-full max-w-md text-center">
        <div className="w-12 h-12 bg-slate-800 border border-slate-700 rounded-2xl flex items-center justify-center mx-auto mb-4">
          <RiCompass3Line className="text-2xl text-slate-500" />
        </div>
        <h1 className="page-title">Page not found</h1>
        <p className="page-lede mx-auto mt-2">
          Nothing lives at <span className="font-mono text-slate-400">{location.pathname}</span>.
        </p>
        <Link
          to={destination}
          className="inline-flex min-h-11 items-center justify-center mt-6 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm font-medium text-white transition-colors"
        >
          {user ? 'Back to your dashboard' : 'Go to sign in'}
        </Link>
      </div>
    </div>
  )
}
