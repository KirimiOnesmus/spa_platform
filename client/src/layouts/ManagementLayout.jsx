import { useEffect, useMemo, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { Bell, Leaf, LogOut, Menu, Plus, Search, X } from 'lucide-react'
import { useSession } from '../stores/session'
import { NAV_BY_ROLE, ROLES } from '../lib/auth'
import NavIcon from '../components/ui/NavIcon'
import BrandLockup from '../components/ui/BrandLockup'
import ThemeToggle from '../components/ui/ThemeToggle'
import './ManagementLayout.css'
import './PlatformAdminTheme.css'
import './OwnerWorkspace.css'
import './StaffWorkspace.css'

function groupNavItems(items) {
  const groups = new Map()
  for (const item of items) {
    const group = item.group ?? ''
    if (!groups.has(group)) groups.set(group, [])
    groups.get(group).push(item)
  }
  return [...groups.entries()]
}

const PAGE_TITLES = {
  '/platform': 'Platform overview',
  '/platform/tenants': 'Tenants',
  '/platform/payments': 'Payments',
  '/platform/api-clients': 'API clients',
  '/platform/users': 'Platform users',
  '/platform/audit-logs': 'Audit logs',
  '/platform/notices': 'Notices',
  '/platform/health': 'System health',
  '/platform/settings': 'Platform settings',
  '/platform/ai': 'Local AI',
  '/app/dashboard': 'Workspace overview',
  '/app/reports': 'My reports',
  '/staff/dashboard': 'My dashboard',
  '/staff/schedule': 'My schedule',
  '/staff/profile': 'My profile',
  '/staff/inbox': 'Inbox',
  '/staff/id-card': 'My ID card',
}

function getPageTitle(pathname) {
  if (PAGE_TITLES[pathname]) return PAGE_TITLES[pathname]
  const match = pathname.match(/^\/platform\/tenants\/new$/)
  if (match) return 'Provision tenant'
  if (/^\/staff\/appointments\/[^/]+/.test(pathname)) return 'Appointment details'
  if (/^\/platform\/tenants\/[^/]+/.test(pathname)) return 'Tenant details'
  const segment = pathname.split('/').filter(Boolean).at(-1)
  return segment ? segment.replace(/-/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()) : 'Dashboard'
}

function initials(name) {
  const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean)
  return parts.length ? parts.slice(0, 2).map((part) => part[0]).join('').toUpperCase() : 'U'
}

function Sidebar({ open, onClose }) {
  const { user, logout } = useSession()
  const navigate = useNavigate()
  const groups = groupNavItems(NAV_BY_ROLE[user?.role] ?? [])
  const isPlatform = user?.role === ROLES.SYSTEM_ADMIN

  function handleLogout() {
    logout()
    navigate('/login')
  }

  return (
    <>
      {open ? <button type="button" className="ml-overlay" onClick={onClose} aria-label="Close navigation" /> : null}
      <aside className={`ml-sidebar ${open ? 'is-open' : ''}`} aria-label="Main sidebar">
        <div className="ml-brand-row">
          <div className="ml-brand-mark" aria-hidden="true"><Leaf strokeWidth={1.5} /></div>
          <BrandLockup role={user?.role} tenantName={user?.tenant?.name} />
          <button type="button" className="ml-close-button" onClick={onClose} aria-label="Close menu">
            <X aria-hidden="true" strokeWidth={1.5} />
          </button>
        </div>

        <div className="ml-workspace-label">
          <span className="ml-workspace-dot" aria-hidden="true" />
          <span>{isPlatform ? 'Platform workspace' : user?.tenant?.name || 'Management workspace'}</span>
        </div>

        <nav className="ml-nav" aria-label="Primary navigation">
          {groups.map(([groupName, items]) => (
            <section className="ml-nav-group" key={groupName || 'main'} aria-label={groupName || 'Main menu'}>
              {groupName ? <h2 className="ml-nav-heading">{groupName}</h2> : null}
              <div className="ml-nav-items">
                {items.map((item) => (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    end={item.path.endsWith('/dashboard') || item.path === '/platform' || item.path === '/staff/schedule' || item.path === '/app/transfers' || item.path === '/app/transfers/new'}
                    onClick={onClose}
                    className={({ isActive }) => `ml-nav-link${isActive ? ' is-active' : ''}`}
                  >
                    <span className="ml-nav-icon"><NavIcon name={item.icon} aria-hidden="true" /></span>
                    <span className="ml-nav-label">{item.label}</span>
                  </NavLink>
                ))}
              </div>
            </section>
          ))}
        </nav>

        <div className="ml-sidebar-footer">
          <div className="ml-user-card">
            <span className="ml-avatar" aria-hidden="true">{initials(user?.name)}</span>
            <span className="ml-user-copy">
              <span className="ml-user-name">{user?.name || 'Account'}</span>
              <span className="ml-user-role">{user?.role?.replaceAll('_', ' ').toLowerCase() || 'User'}</span>
            </span>
          </div>
          <button type="button" onClick={handleLogout} className="ml-nav-link ml-signout">
            <span className="ml-nav-icon"><LogOut aria-hidden="true" strokeWidth={1.5} /></span>
            <span className="ml-nav-label">Sign out</span>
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
  const pageTitle = getPageTitle(location.pathname)
  const [search, setSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const matches = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return []
    return (NAV_BY_ROLE[user?.role] ?? []).filter((item) => item.label.toLowerCase().includes(query)).slice(0, 5)
  }, [search, user?.role])
  const canBook = [ROLES.OWNER, ROLES.MANAGER].includes(user?.role)
  const inboxPath = user?.role === ROLES.SYSTEM_ADMIN
    ? '/platform/notices'
    : user?.role === ROLES.STAFF
      ? '/staff/inbox'
      : '/app/inbox'

  return (
    <header className="ml-topbar">
      <div className="ml-topbar-context">
        <button type="button" className="ml-menu-button" aria-label="Open navigation" onClick={onMenuOpen}>
          <Menu aria-hidden="true" strokeWidth={1.5} />
        </button>
        <div className="ml-breadcrumbs">
          <span className="ml-breadcrumb-root">{user?.role === ROLES.SYSTEM_ADMIN ? 'Platform' : user?.tenant?.name || 'Workspace'}</span>
          <span className="ml-breadcrumb-separator" aria-hidden="true">/</span>
          <h1 className="ml-page-title">{pageTitle}</h1>
        </div>
      </div>

      <div className="ml-topbar-actions">
        <div className={`ml-global-search${searchOpen ? ' is-open' : ''}`}>
          <Search aria-hidden="true" strokeWidth={1.5} />
          <input
            type="search"
            aria-label="Search workspace pages"
            placeholder="Search pages"
            value={search}
            onFocus={() => setSearchOpen(true)}
            onBlur={() => window.setTimeout(() => setSearchOpen(false), 120)}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && matches[0]) navigate(matches[0].path)
              if (event.key === 'Escape') { setSearch(''); setSearchOpen(false); event.currentTarget.blur() }
            }}
          />
          {searchOpen && search.trim() && (
            <div className="ml-search-results" role="listbox" aria-label="Matching pages">
              {matches.length ? matches.map((item) => (
                <Link key={item.path} to={item.path} onMouseDown={(event) => event.preventDefault()} onClick={() => setSearch('')}>
                  <NavIcon name={item.icon} aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              )) : <p>No matching pages</p>}
            </div>
          )}
        </div>
        {canBook && (
          <Link to="/app/appointments?create=1" className="ml-new-booking"><Plus aria-hidden="true" strokeWidth={1.5} /><span>New booking</span></Link>
        )}
        <ThemeToggle className="ml-toolbar-button" />
        <button
          type="button"
          className="ml-toolbar-button ml-notifications-button"
          aria-label="Open notifications"
          title="Notifications"
          onClick={() => navigate(inboxPath)}
        >
          <Bell aria-hidden="true" strokeWidth={1.5} />
        </button>
        <span className="ml-topbar-divider" aria-hidden="true" />
        <div className="ml-account-button" aria-label={user?.name ? `Signed in as ${user.name}` : 'Account'}>
          <span className="ml-avatar ml-avatar-small" aria-hidden="true">{initials(user?.name)}</span>
          <span className="ml-account-copy">
            <span className="ml-account-name">{user?.name || 'Account'}</span>
            <span className="ml-account-role">{user?.role?.replaceAll('_', ' ').toLowerCase() || 'User'}</span>
          </span>
        </div>
      </div>
    </header>
  )
}

export default function ManagementLayout({ children }) {
  const { user } = useSession()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const location = useLocation()

  useEffect(() => { setSidebarOpen(false) }, [location.pathname])

  useEffect(() => {
    if (!sidebarOpen) return undefined
    const onKeyDown = (event) => { if (event.key === 'Escape') setSidebarOpen(false) }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [sidebarOpen])

  return (
    <div className="management-layout" data-role={user?.role}>
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="ml-main-column">
        <TopBar onMenuOpen={() => setSidebarOpen(true)} />
        <main className="ml-workspace">
          <div className="ml-content-width">{children}</div>
        </main>
      </div>
    </div>
  )
}
