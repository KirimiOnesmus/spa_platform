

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
    { label: 'Health', path: '/platform/health', icon: 'health', group: 'System' },
    { label: 'Settings', path: '/platform/settings', icon: 'settings', group: 'System' },
  ],
  [ROLES.OWNER]: [
    { label: 'Dashboard', path: '/app/dashboard', icon: 'dashboard', group: 'Overview' },
    { label: 'Appointments', path: '/app/appointments', icon: 'appointments', group: 'Overview' },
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
  ],
  [ROLES.MANAGER]: [
    { label: 'Dashboard', path: '/app/dashboard', icon: 'dashboard', group: 'Overview' },
    { label: 'Appointments', path: '/app/appointments', icon: 'appointments', group: 'Overview' },
    { label: 'Staff', path: '/app/staff', icon: 'staff', group: 'People' },
    { label: 'Attendance', path: '/app/attendance', icon: 'attendance', group: 'People' },
    { label: 'Scanners', path: '/app/devices', icon: 'devices', group: 'People' },
    { label: 'Services', path: '/app/services', icon: 'services', group: 'Operations' },
    { label: 'Orders', path: '/app/orders', icon: 'orders', group: 'Operations' },
    { label: 'Inventory', path: '/app/inventory', icon: 'inventory', group: 'Operations' },
    { label: 'Transfers', path: '/app/transfers', icon: 'transfers', group: 'Operations' },
    { label: 'Packages', path: '/app/packages', icon: 'packages', group: 'Operations' },
  ],
  [ROLES.DISPATCH]: [
    { label: 'Dashboard', path: '/app/dashboard', icon: 'dashboard', group: 'Overview' },
    { label: 'Create Transfer', path: '/app/transfers/new', icon: 'transfers', group: 'Transfers' },
    { label: 'My Transfers', path: '/app/transfers', icon: 'transfers', group: 'Transfers' },
  ],
  [ROLES.STAFF]: [
    { label: 'My Schedule', path: '/staff/schedule', icon: 'schedule', group: 'Work' },
    { label: 'My ID Card', path: '/staff/id-card', icon: 'idcard', group: 'Work' },
    { label: 'Appointments', path: '/staff/appointments', icon: 'appointments', group: 'Work' },
  ],
}

export function getHomeForRole(role) {
  const map = {
    [ROLES.SYSTEM_ADMIN]: '/platform',
    [ROLES.OWNER]: '/app/dashboard',
    [ROLES.MANAGER]: '/app/dashboard',
    [ROLES.DISPATCH]: '/app/dashboard',
    [ROLES.STAFF]: '/staff/schedule',
  }
  return map[role] ?? '/login'
}
