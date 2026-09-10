import { useState, useEffect } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { RiMenuLine, RiCloseLine, RiLogoutBoxLine, RiNotification3Line } from 'react-icons/ri'
import { useSession } from '../stores/session'
import { NAV_BY_ROLE, ROLES } from '../lib/auth'
import NavIcon from '../components/ui/NavIcon'
import BrandLockup from '../components/ui/BrandLockup'
import ThemeToggle from '../components/ui/ThemeToggle'


function groupNavItems(items) {
  const groups = {}
  for (const item of items) {
    const g = item.group ?? ''
    if (!groups[g]) groups[g] = []
    groups[g].push(item)
  }
  return Object.entries(groups)
}

function Sidebar({ open, onClose }) {
  const { user, logout } = useSession()
  const navigate = useNavigate()
  const navItems = NAV_BY_ROLE[user?.role] ?? []
  const groups = groupNavItems(navItems)

  function handleLogout() {
    logout()
    navigate('/login')
  }

  const linkBase = 'flex items-center gap-3 min-h-11 px-3 py-2 rounded-xl text-sm font-medium transition-colors w-full text-left'
  const activeLink = 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/20'
  const inactiveLink = 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'

  return (
    <>

      {open && (
        <div
          className="fixed inset-0 bg-black/60 z-40 lg:hidden"
          onClick={onClose}
        />
      )}


      <aside className={`
        fixed top-0 left-0 h-screen w-64 bg-slate-900 border-r border-slate-800 z-50
        flex flex-col shrink-0 transition-transform duration-200
        ${open ? 'translate-x-0' : '-translate-x-full'}
        lg:translate-x-0 lg:sticky lg:top-0 lg:z-auto
      `}>

        <div className="flex items-center justify-between px-4 py-4 border-b border-slate-800">
          <BrandLockup role={user?.role} tenantName={user?.tenant?.name} />
          <button
            type="button"
            aria-label="Close menu"
            onClick={onClose}
            className="lg:hidden flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:text-slate-300 hover:bg-slate-800"
          >
            <RiCloseLine className="text-xl" aria-hidden="true" />
          </button>
        </div>



        <nav className="flex-1 min-h-0 overflow-y-auto py-3 px-1 space-y-4">
          {groups.map(([groupName, items]) => (
            <div key={groupName || 'main'}>
              {groupName ? (
                <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                  {groupName}
                </p>
              ) : null}
              <div className="space-y-0.5">
                {items.map(item => (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    end={
                      item.path.endsWith('/dashboard')
                      || item.path === '/platform'
                      || item.path === '/staff/schedule'
                      || item.path === '/app/transfers'
                      || item.path === '/app/transfers/new'
                    }
                    onClick={onClose}
                    className={({ isActive }) =>
                      `${linkBase} ${isActive ? activeLink : inactiveLink}`
                    }
                  >
                    <NavIcon name={item.icon} className="text-base shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="px-3 py-3 border-t border-slate-800">
          <button
            type="button"
            onClick={handleLogout}
            className={`${linkBase} ${inactiveLink} text-red-500/80 hover:text-red-400 hover:bg-red-500/10`}
          >
            <RiLogoutBoxLine className="text-base shrink-0" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>
    </>
  )
}

function TopBar({ onMenuOpen }) {
  const { user } = useSession()
  const location = useLocation()
  const navigate = useNavigate()

  const seg = location.pathname.split('/').filter(Boolean)
  const rawTitle = seg[seg.length - 1] ?? 'Dashboard'
  const pageTitle = rawTitle.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
  const inboxPath = user?.role === ROLES.SYSTEM_ADMIN
    ? '/platform/notices'
    : user?.role === ROLES.STAFF
      ? '/staff/inbox'
      : '/app/inbox'

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-slate-800 bg-slate-900/95 px-4 backdrop-blur-md md:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          aria-label="Open navigation"
          onClick={onMenuOpen}
          className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-200 lg:hidden"
        >
          <RiMenuLine className="text-lg" aria-hidden="true" />
        </button>
        <h1 className="truncate text-sm font-semibold text-white lg:hidden">{pageTitle}</h1>
      </div>

      <div className="flex items-center gap-1">
        <ThemeToggle />
        <button
          type="button"
          aria-label="Notifications"
          onClick={() => navigate(inboxPath)}
          className="relative flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-800 hover:text-slate-300"
        >
          <RiNotification3Line className="text-base" aria-hidden="true" />
          <span className="absolute right-2.5 top-2.5 h-1.5 w-1.5 rounded-full bg-indigo-500" aria-hidden="true" />
        </button>
        <div
          title={user?.name ?? 'Account'}
          aria-label={user?.name ? `Signed in as ${user.name}` : 'Account'}
          className="ml-1 flex h-11 w-11 items-center justify-center rounded-full border border-indigo-500/20 bg-indigo-500/10 text-sm font-bold text-indigo-300"
        >
          {user?.name?.[0] ?? '?'}
        </div>
      </div>
    </header>
  )
}

export default function ManagementLayout({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const location = useLocation()

  // Close sidebar on route change
  useEffect(() => { setSidebarOpen(false) }, [location.pathname])

  return (
    <div className="h-screen bg-slate-950 flex overflow-hidden">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />


      <div className="flex-1 flex flex-col min-w-0 min-h-0 h-screen overflow-hidden">
        <TopBar onMenuOpen={() => setSidebarOpen(true)} />
        <main className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto w-full max-w-[1400px]">
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
