

export const ROLES = {
  SYSTEM_ADMIN: 'SYSTEM_ADMIN',
  OWNER: 'OWNER',
  MANAGER: 'MANAGER',
  DISPATCH: 'DISPATCH',
  STAFF: 'STAFF',
}

export const NAV_BY_ROLE = {
  [ROLES.SYSTEM_ADMIN]: [
    { label: 'Dashboard', path: '/platform', icon: 'dashboard', group: 'Platform' },
    { label: 'Tenants', path: '/platform/tenants', icon: 'tenants', group: 'Platform' },
    { label: 'Payments', path: '/platform/payments', icon: 'payments', group: 'Platform' },
    { label: 'API Clients', path: '/platform/api-clients', icon: 'api', group: 'Platform' },
    { label: 'Users', path: '/platform/users', icon: 'users', group: 'Platform' },
    { label: 'Audit Logs', path: '/platform/audit-logs', icon: 'audit', group: 'System' },
    { label: 'Notices', path: '/platform/notices', icon: 'audit', group: 'System' },
    { label: 'Health', path: '/platform/health', icon: 'health', group: 'System' },
    { label: 'Settings', path: '/platform/settings', icon: 'settings', group: 'System' },
    { label: 'Local AI', path: '/platform/ai', icon: 'analytics', group: 'System' },
  ],
  [ROLES.OWNER]: [
    { label: 'Dashboard', path: '/app/dashboard', icon: 'dashboard', group: 'Overview' },
    { label: 'Appointments', path: '/app/appointments', icon: 'appointments', group: 'Overview' },
    { label: 'Conversations', path: '/app/conversations', icon: 'chat', group: 'Overview' },
    { label: 'AI activity', path: '/app/ai-activity', icon: 'analytics', group: 'Overview' },
    { label: 'Branches', path: '/app/branches', icon: 'branches', group: 'People' },
    { label: 'Staff', path: '/app/staff', icon: 'staff', group: 'People' },
    { label: 'Attendance', path: '/app/attendance', icon: 'attendance', group: 'People' },
    { label: 'Scanners', path: '/app/devices', icon: 'devices', group: 'People' },
    { label: 'Customers', path: '/app/customers', icon: 'customers', group: 'People' },
    { label: 'Services', path: '/app/services', icon: 'services', group: 'Catalogue' },
    { label: 'Packages', path: '/app/packages', icon: 'packages', group: 'Catalogue' },
    { label: 'Products', path: '/app/products', icon: 'products', group: 'Catalogue' },
    { label: 'Inventory', path: '/app/inventory', icon: 'inventory', group: 'Stock' },
    { label: 'Transfers', path: '/app/transfers', icon: 'transfers', group: 'Stock' },
    { label: 'Orders', path: '/app/orders', icon: 'orders', group: 'Revenue' },
    { label: 'Payments', path: '/app/payments', icon: 'payments', group: 'Revenue' },
    { label: 'Promotions', path: '/app/promotions', icon: 'promotions', group: 'Revenue' },
    { label: 'Reviews', path: '/app/reviews', icon: 'reviews', group: 'Revenue' },
    { label: 'Analytics', path: '/app/analytics', icon: 'analytics', group: 'Insights' },
    { label: 'Branding', path: '/app/settings', icon: 'settings', group: 'Insights' },
  ],
  [ROLES.MANAGER]: [
    { label: 'Dashboard', path: '/app/dashboard', icon: 'dashboard', group: 'Overview' },
    { label: 'Appointments', path: '/app/appointments', icon: 'appointments', group: 'Overview' },
    { label: 'Conversations', path: '/app/conversations', icon: 'chat', group: 'Overview' },
    { label: 'AI activity', path: '/app/ai-activity', icon: 'analytics', group: 'Overview' },
    { label: 'Staff', path: '/app/staff', icon: 'staff', group: 'People' },
    { label: 'Attendance', path: '/app/attendance', icon: 'attendance', group: 'People' },
    { label: 'Services', path: '/app/services', icon: 'services', group: 'Operations' },
    { label: 'Products', path: '/app/products', icon: 'products', group: 'Operations' },
    { label: 'Orders', path: '/app/orders', icon: 'orders', group: 'Operations' },
    { label: 'Inventory', path: '/app/inventory', icon: 'inventory', group: 'Operations' },
    { label: 'Transfers', path: '/app/transfers', icon: 'transfers', group: 'Operations' },
    { label: 'Packages', path: '/app/packages', icon: 'packages', group: 'Operations' },
    { label: 'Payments', path: '/app/payments', icon: 'payments', group: 'Operations' },
    { label: 'Analytics', path: '/app/analytics', icon: 'analytics', group: 'Insights' },
  ],
  [ROLES.DISPATCH]: [
    { label: 'Dashboard', path: '/app/dashboard', icon: 'dashboard' },
    { label: 'Create Transfer', path: '/app/transfers/new', icon: 'transfers' },
    { label: 'Scan & Dispatch', path: '/app/dispatch', icon: 'orders' },
    { label: 'My Transfers', path: '/app/transfers', icon: 'transfers' },
    { label: 'Reports', path: '/app/reports', icon: 'analytics' },
    { label: 'My Profile', path: '/app/profile', icon: 'users' },
  ],
  [ROLES.STAFF]: [
    { label: 'Dashboard', path: '/staff/dashboard', icon: 'dashboard' },
    { label: 'My Schedule', path: '/staff/schedule', icon: 'schedule' },
    { label: 'My Reports', path: '/app/reports', icon: 'analytics' },
    { label: 'Inbox', path: '/staff/inbox', icon: 'audit' },
    { label: 'My Profile', path: '/staff/profile', icon: 'idcard' },
    { label: 'My ID card', path: '/staff/id-card', icon: 'idcard' },
  ],
}

export function getHomeForRole(role) {
  const map = {
    [ROLES.SYSTEM_ADMIN]: '/platform',
    [ROLES.OWNER]: '/app/dashboard',
    [ROLES.MANAGER]: '/app/dashboard',
    [ROLES.DISPATCH]: '/app/dashboard',
    [ROLES.STAFF]: '/staff/dashboard',
  }
  return map[role] ?? '/login'
}

export function postLoginPath(user, fromPath) {
  if (user?.mustChangePassword) return '/change-password'
  const home = getHomeForRole(user?.role)
  if (!fromPath || fromPath === '/login' || fromPath === '/mfa') return home
  if (home === '/platform' && fromPath.startsWith('/platform')) return fromPath
  if (home.startsWith('/app') && fromPath.startsWith('/app')) return fromPath
  if (home.startsWith('/staff') && fromPath.startsWith('/staff')) return fromPath
  return home
}
