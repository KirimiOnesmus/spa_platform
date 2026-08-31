import { Routes, Route, Navigate } from 'react-router-dom'
import { SessionProvider } from './stores/session'
import { ROLES } from './lib/auth'
import { RequireAuth, RequireRole, RequirePasswordChanged } from './app/guards'
import ManagementLayout from './layouts/ManagementLayout'
import LoginPage from './pages/auth/LoginPage'
import MfaPage from './pages/auth/MfaPage'
import ChangePasswordPage from './pages/auth/ChangePasswordPage'
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage'
import ResetPasswordPage from './pages/auth/ResetPasswordPage'
import DashboardPage from './pages/owner/DashboardPage'
import AppointmentsPage from './pages/owner/AppointmentsPage'
import BranchesPage from './pages/owner/BranchesPage'
import StaffPage from './pages/owner/StaffPage'
import AttendancePage from './pages/owner/AttendancePage'
import DevicesPage from './pages/owner/DevicesPage'
import DeviceConfigurePage from './pages/owner/DeviceConfigurePage'
import ServicesPage from './pages/owner/ServicesPage'
import CustomersPage from './pages/owner/CustomersPage'
import OrdersPage from './pages/owner/OrdersPage'
import InventoryPage from './pages/owner/InventoryPage'
import AnalyticsPage from './pages/owner/AnalyticsPage'
import AppointmentDetailsPage from './pages/owner/AppointmentDetailsPage'
import CustomerDetailsPage from './pages/owner/CustomerDetailsPage'
import ServiceDetailsPage from './pages/owner/ServiceDetailsPage'
import OrderDetailsPage from './pages/owner/OrderDetailsPage'
import PackagesPage from './pages/owner/PackagesPage'
import ProductsPage from './pages/owner/ProductsPage'
import TransfersPage from './pages/owner/TransfersPage'
import CreateTransferPage from './pages/owner/CreateTransferPage'
import PaymentsPage from './pages/owner/PaymentsPage'
import PromotionsPage from './pages/owner/PromotionsPage'
import ReviewsPage from './pages/owner/ReviewsPage'
import SettingsPage from './pages/owner/SettingsPage'
import PlatformDashboard from './pages/platform/PlatformDashboard'
import TenantsPage from './pages/platform/TenantsPage'
import TenantFormPage from './pages/platform/TenantFormPage'
import TenantProvisionPage from './pages/platform/TenantProvisionPage'
import TenantDetailsPage from './pages/platform/TenantDetailsPage'
import PlatformPaymentsPage from './pages/platform/PlatformPaymentsPage'
import ApiClientsPage from './pages/platform/ApiClientsPage'
import ApiManagementLayout from './pages/platform/ApiManagementLayout'
import ApiClientFormPage from './pages/platform/ApiClientFormPage'
import ApiClientDetailsPage from './pages/platform/ApiClientDetailsPage'
import UsersPage from './pages/platform/UsersPage'
import AuditLogsPage from './pages/platform/AuditLogsPage'
import HealthPage from './pages/platform/HealthPage'
import ApiScopesPage from './pages/platform/ApiScopesPage'
import ApiActivityPage from './pages/platform/ApiActivityPage'
import SchedulePage from './pages/staff/SchedulePage'
import StaffIdCardPage from './pages/staff/StaffIdCardPage'
import StaffDashboard from './pages/staff/StaffDashboard'
import ProfilePage from './pages/staff/ProfilePage'
import DispatchReviewPage from './pages/dispatch/DispatchReviewPage'
import InboxPage from './pages/InboxPage'
import RatePage from './pages/public/RatePage'
import ScannerKioskPage from './pages/public/ScannerKioskPage'
import NotFoundPage from './pages/NotFoundPage'
import PlatformSettingsPage from './pages/platform/PlatformSettingsPage'

const OWNER_MANAGER = [ROLES.OWNER, ROLES.MANAGER]
const OWNER_ONLY = [ROLES.OWNER]
const ADMIN_ONLY = [ROLES.SYSTEM_ADMIN]
const STAFF_ONLY = [ROLES.STAFF]
const DISPATCH_ONLY = [ROLES.DISPATCH]
const TENANT_OPS = [ROLES.OWNER, ROLES.MANAGER, ROLES.DISPATCH, ROLES.STAFF]

function AppShell({ roles, children }) {
  return (
    <RequireAuth>
      <RequirePasswordChanged>
        <RequireRole roles={roles}>
          <ManagementLayout>{children}</ManagementLayout>
        </RequireRole>
      </RequirePasswordChanged>
    </RequireAuth>
  )
}

export default function App() {
  return (
    <SessionProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/mfa" element={<MfaPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/change-password" element={<RequireAuth><ChangePasswordPage /></RequireAuth>} />

        <Route path="/platform" element={<AppShell roles={ADMIN_ONLY}><PlatformDashboard /></AppShell>} />
        <Route path="/platform/tenants" element={<AppShell roles={ADMIN_ONLY}><TenantsPage /></AppShell>} />
        <Route path="/platform/tenants/new" element={<AppShell roles={ADMIN_ONLY}><TenantProvisionPage /></AppShell>} />
        <Route path="/platform/tenants/:tenantId/edit" element={<AppShell roles={ADMIN_ONLY}><TenantFormPage /></AppShell>} />
        <Route path="/platform/tenants/:tenantId/scanners/new" element={<AppShell roles={ADMIN_ONLY}><DeviceConfigurePage /></AppShell>} />
        <Route path="/platform/tenants/:tenantId/scanners" element={<AppShell roles={ADMIN_ONLY}><DevicesPage /></AppShell>} />
        <Route path="/platform/tenants/:tenantId" element={<AppShell roles={ADMIN_ONLY}><TenantDetailsPage /></AppShell>} />
        <Route path="/platform/payments" element={<AppShell roles={ADMIN_ONLY}><PlatformPaymentsPage /></AppShell>} />
        <Route path="/platform/api-clients" element={<AppShell roles={ADMIN_ONLY}><ApiManagementLayout /></AppShell>}>
          <Route index element={<ApiClientsPage />} />
          <Route path="scopes" element={<ApiScopesPage />} />
          <Route path="activity" element={<ApiActivityPage />} />
        </Route>
        <Route path="/platform/api-clients/new" element={<AppShell roles={ADMIN_ONLY}><ApiClientFormPage /></AppShell>} />
        <Route path="/platform/api-clients/:clientId/edit" element={<AppShell roles={ADMIN_ONLY}><ApiClientFormPage /></AppShell>} />
        <Route path="/platform/api-clients/:clientId" element={<AppShell roles={ADMIN_ONLY}><ApiClientDetailsPage /></AppShell>} />
        <Route path="/platform/users" element={<AppShell roles={ADMIN_ONLY}><UsersPage /></AppShell>} />
        <Route path="/platform/audit-logs" element={<AppShell roles={ADMIN_ONLY}><AuditLogsPage /></AppShell>} />
        <Route path="/platform/health" element={<AppShell roles={ADMIN_ONLY}><HealthPage /></AppShell>} />
        <Route path="/platform/settings" element={<AppShell roles={ADMIN_ONLY}><PlatformSettingsPage /></AppShell>} />
        <Route path="/platform/notices" element={<AppShell roles={ADMIN_ONLY}><InboxPage platform /></AppShell>} />
        <Route path="/rate/:token" element={<RatePage />} />
        <Route path="/device" element={<ScannerKioskPage />} />

        {/* App — Owner + Manager */}
        <Route path="/app/dashboard" element={<AppShell roles={[...OWNER_MANAGER, ROLES.DISPATCH]}><DashboardPage /></AppShell>} />
        <Route path="/app/appointments" element={<AppShell roles={OWNER_MANAGER}><AppointmentsPage /></AppShell>} />
        <Route path="/app/appointments/:appointmentId" element={<AppShell roles={OWNER_MANAGER}><AppointmentDetailsPage /></AppShell>} />
        <Route path="/app/branches" element={<AppShell roles={OWNER_ONLY}><BranchesPage /></AppShell>} />
        <Route path="/app/staff" element={<AppShell roles={OWNER_MANAGER}><StaffPage /></AppShell>} />
        <Route path="/app/attendance" element={<AppShell roles={OWNER_MANAGER}><AttendancePage /></AppShell>} />
        <Route path="/app/devices" element={<AppShell roles={OWNER_ONLY}><DevicesPage /></AppShell>} />
        <Route path="/app/devices/new" element={<AppShell roles={OWNER_ONLY}><DeviceConfigurePage /></AppShell>} />
        <Route path="/app/services" element={<AppShell roles={OWNER_MANAGER}><ServicesPage /></AppShell>} />
        <Route path="/app/services/:serviceId" element={<AppShell roles={OWNER_MANAGER}><ServiceDetailsPage /></AppShell>} />
        <Route path="/app/packages" element={<AppShell roles={OWNER_MANAGER}><PackagesPage /></AppShell>} />
        <Route path="/app/customers" element={<AppShell roles={OWNER_ONLY}><CustomersPage /></AppShell>} />
        <Route path="/app/customers/:customerId" element={<AppShell roles={OWNER_ONLY}><CustomerDetailsPage /></AppShell>} />
        <Route path="/app/products" element={<AppShell roles={OWNER_ONLY}><ProductsPage /></AppShell>} />
        <Route path="/app/inventory" element={<AppShell roles={OWNER_MANAGER}><InventoryPage /></AppShell>} />
        <Route path="/app/transfers" element={<AppShell roles={[...OWNER_MANAGER, ROLES.DISPATCH]}><TransfersPage /></AppShell>} />
        <Route path="/app/transfers/new" element={<AppShell roles={[...OWNER_MANAGER, ROLES.DISPATCH]}><CreateTransferPage /></AppShell>} />
        <Route path="/app/orders" element={<AppShell roles={OWNER_MANAGER}><OrdersPage /></AppShell>} />
        <Route path="/app/orders/:orderId" element={<AppShell roles={[...OWNER_MANAGER, ROLES.DISPATCH]}><OrderDetailsPage /></AppShell>} />
        <Route path="/app/payments" element={<AppShell roles={OWNER_MANAGER}><PaymentsPage /></AppShell>} />
        <Route path="/app/promotions" element={<AppShell roles={OWNER_ONLY}><PromotionsPage /></AppShell>} />
        <Route path="/app/reviews" element={<AppShell roles={OWNER_ONLY}><ReviewsPage /></AppShell>} />
        <Route path="/app/analytics" element={<AppShell roles={OWNER_ONLY}><AnalyticsPage /></AppShell>} />
        <Route path="/app/settings" element={<AppShell roles={OWNER_ONLY}><SettingsPage /></AppShell>} />
        <Route path="/app/inbox" element={<AppShell roles={TENANT_OPS}><InboxPage /></AppShell>} />
        <Route path="/app/dispatch" element={<AppShell roles={DISPATCH_ONLY}><DispatchReviewPage /></AppShell>} />
        <Route path="/app/profile" element={<AppShell roles={DISPATCH_ONLY}><ProfilePage /></AppShell>} />

        {/* Staff portal */}
        <Route path="/staff/dashboard" element={<AppShell roles={STAFF_ONLY}><StaffDashboard /></AppShell>} />
        <Route path="/staff/schedule" element={<AppShell roles={STAFF_ONLY}><SchedulePage /></AppShell>} />
        <Route path="/staff/profile" element={<AppShell roles={STAFF_ONLY}><ProfilePage /></AppShell>} />
        <Route path="/staff/inbox" element={<AppShell roles={STAFF_ONLY}><InboxPage /></AppShell>} />
        <Route path="/staff/id-card" element={<AppShell roles={STAFF_ONLY}><StaffIdCardPage /></AppShell>} />
        <Route path="/staff/appointments/:appointmentId" element={<AppShell roles={STAFF_ONLY}><AppointmentDetailsPage /></AppShell>} />

        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </SessionProvider>
  )
}
