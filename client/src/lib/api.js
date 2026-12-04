/**
 * API client.
 *
 * Access tokens are memory-only. Refresh tokens are persisted so a hard
 * browser refresh can restore the authenticated session without exposing the
 * access token to localStorage.
 */

import { sanitizePublicToken } from './publicToken'

// VITE_API_BASE_URL is the API root without the version segment. Relative by
// default so dev requests flow through the Vite proxy.
const API_ROOT = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '')
const BASE = `${API_ROOT}/v1`
const REFRESH_STORAGE_KEY = 'spa.refreshToken'

// Survive Vite HMR so concurrent polls cannot rotate the same refresh token
// twice and kill the session.
const authState = (typeof window !== 'undefined'
  ? (window.__spaAuth ??= { accessToken: null, refreshToken: null, refreshPromise: null, onUnauthenticated: null })
  : { accessToken: null, refreshToken: null, refreshPromise: null, onUnauthenticated: null })

function readStoredRefreshToken() {
  try {
    return window.localStorage.getItem(REFRESH_STORAGE_KEY)
  } catch {
    return null
  }
}

function writeStoredRefreshToken(token) {
  try {
    if (token) window.localStorage.setItem(REFRESH_STORAGE_KEY, token)
    else window.localStorage.removeItem(REFRESH_STORAGE_KEY)
  } catch {
    // Storage may be unavailable in privacy-restricted environments.
  }
}

export function getRefreshToken() {
  return authState.refreshToken ?? readStoredRefreshToken()
}

export function setTokens({ accessToken, refreshToken }) {
  authState.accessToken = accessToken ?? null
  if (refreshToken !== undefined) {
    authState.refreshToken = refreshToken ?? null
    writeStoredRefreshToken(authState.refreshToken)
  } else if (!authState.refreshToken) {
    authState.refreshToken = readStoredRefreshToken()
  }
}

export function clearTokens() {
  authState.accessToken = null
  authState.refreshToken = null
  writeStoredRefreshToken(null)
}

export function setUnauthenticatedHandler(fn) {
  authState.onUnauthenticated = fn
}

function isAnonymousAuthPath(path) {
  return (
    path.startsWith('/auth/login') ||
    path.startsWith('/auth/mfa') ||
    path.startsWith('/auth/token/refresh') ||
    path.startsWith('/auth/password/') ||
    path === '/auth/logout' ||
    path.startsWith('/public/')
  )
}

async function silentRefresh() {
  const refreshToken = getRefreshToken()
  if (!refreshToken) return { ok: false, fatal: true }
  if (authState.refreshPromise) return authState.refreshPromise

  authState.refreshPromise = (async () => {
    try {
      const res = await fetch(`${BASE}/auth/token/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      })
      if (res.status === 401 || res.status === 403) return { ok: false, fatal: true }
      if (!res.ok) return { ok: false, fatal: false }
      const json = await res.json().catch(() => null)
      const data = json?.data ?? json
      if (!data?.accessToken || !data?.refreshToken) return { ok: false, fatal: true }

      setTokens({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
      })
      return { ok: true, fatal: false }
    } catch {
      return { ok: false, fatal: false }
    } finally {
      authState.refreshPromise = null
    }
  })()

  return authState.refreshPromise
}

export async function restoreAccessToken() {
  if (authState.accessToken) return true
  const result = await silentRefresh()
  return result.ok === true
}

async function request(path, options = {}, retried = false) {
  const { body, method = 'GET', params, returnEnvelope = false, ...rest } = options
  const url = new URL(`${BASE}${path}`, window.location.origin)

  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null) url.searchParams.set(k, v)
    })
  }

  const headers = { 'Content-Type': 'application/json', ...rest.headers }
  if (authState.accessToken) headers.Authorization = `Bearer ${authState.accessToken}`

  const res = await fetch(url.toString(), {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })

  if (res.status === 401 && !retried && !isAnonymousAuthPath(path)) {
    const refreshed = await silentRefresh()
    if (refreshed.ok) return request(path, options, true)
    if (refreshed.fatal) {
      clearTokens()
      authState.onUnauthenticated?.()
      throw new ApiError(401, 'Session expired')
    }
    throw new ApiError(503, 'Cannot reach the API. Try again.')
  }

  const json = await res.json().catch(() => null)
  if (!res.ok) {
    const msg =
      json?.error?.details?.[0]?.message ??
      json?.error?.message ??
      json?.message ??
      'Request failed'
    const code = json?.error?.code ?? null
    throw new ApiError(res.status, msg, code)
  }

  return returnEnvelope ? json : (json?.data ?? json)
}

export class ApiError extends Error {
  constructor(status, message, code = null) {
    super(message)
    this.status = status
    this.code = code
  }
}

const api = {
  get:    (path, params, opts) => request(path, { method: 'GET', params, ...opts }),
  getWithMeta: (path, params, opts) => request(path, { method: 'GET', params, returnEnvelope: true, ...opts }),
  post:   (path, body, opts) => request(path, { method: 'POST', body, ...opts }),
  patch:  (path, body, opts) => request(path, { method: 'PATCH', body, ...opts }),
  put:    (path, body, opts) => request(path, { method: 'PUT', body, ...opts }),
  delete: (path, opts) => request(path, { method: 'DELETE', ...opts }),
}

export const authApi = {
  login(email, password) {
    return api.post('/auth/login', { email, password })
  },
  verifyMfa(mfaPendingToken, code) {
    return api.post('/auth/mfa/verify', { mfaPendingToken, code })
  },
  logout(refreshToken) {
    return api.post('/auth/logout', { refreshToken })
  },
  logoutAll() {
    return api.post('/auth/logout/all')
  },
  me() {
    return api.get('/auth/me')
  },
  changePassword(body) {
    return api.post('/auth/password/change', body)
  },
  requestPasswordReset(email) {
    return api.post('/auth/password/reset-request', { email })
  },
  resetPassword(body) {
    return api.post('/auth/password/reset', body)
  },
}

export const reportsApi = {
    getMyReport(params) { return api.getWithMeta('/reports/my', params) },
  getDashboard(params) { return api.get('/reports/dashboard', params) },
  getAppointmentSummary(params) { return api.get('/reports/appointments/summary', params) },
  getAppointmentTrend(params) { return api.get('/reports/appointments/trend', params) },
  getRevenueSummary(params) { return api.get('/reports/revenue/summary', params) },
  getRevenueTrend(params) { return api.get('/reports/revenue/trend', params) },
  getRevenueByService(params) { return api.get('/reports/revenue/by-service', params) },
  getRevenueByBranch(params) { return api.get('/reports/revenue/by-branch', params) },
  getCustomerSummary(params) { return api.get('/reports/customers/summary', params) },
  getTopCustomers(params) { return api.get('/reports/customers/top', params) },
  getRatingsSummary(params) { return api.get('/reports/ratings/summary', params) },
  getStaffPerformance(params) { return api.get('/reports/staff/performance', params) },
  getPlatformTenants(params) { return api.get('/reports/platform/tenants', params) },
}

export const platformApi = {
  getPlatformSettings() { return api.get('/platform/settings') },
  updatePlatformSettings(settings) { return api.patch('/platform/settings', { settings }) },
  listTenants(params) { return api.getWithMeta('/platform/tenants', params) },
  getTenant(tenantId) { return api.get(`/platform/tenants/${tenantId}`) },
  getTenantCommunications(tenantId) { return api.get(`/platform/tenants/${tenantId}/communications`) },
  saveTenantEmail(tenantId, body) { return api.put(`/platform/tenants/${tenantId}/communications/email`, body) },
  saveTenantWhatsapp(tenantId, body) { return api.put(`/platform/tenants/${tenantId}/communications/whatsapp`, body) },
  createTenant(body) { return api.post('/platform/tenants', body) },
  provisionTenant(body) { return api.post('/platform/tenants/provision', body) },
  updateTenant(tenantId, body) { return api.patch(`/platform/tenants/${tenantId}`, body) },
  updateTenantStatus(tenantId, body) { return api.patch(`/platform/tenants/${tenantId}/status`, body) },
  getDetailedHealth() { return api.get('/platform/health/detailed') },
  getStoreCollection(collection, params) { return api.get(`/platform/store/${collection}`, params) },
  listPaymentAccounts(params) { return api.getWithMeta('/platform/payments/accounts', params) },
  getPaymentAccount(accountId) { return api.get(`/platform/payments/accounts/${accountId}`) },
  createPaymentAccount(body) { return api.post('/platform/payments/accounts', body) },
  updatePaymentAccount(accountId, body) { return api.patch(`/platform/payments/accounts/${accountId}`, body) },
  listPaymentProviders() { return api.get('/platform/payments/providers') },
  getPaymentProvider(providerConfigId) { return api.get(`/platform/payments/providers/${providerConfigId}`) },
  savePaymentProvider(body) { return api.post('/platform/payments/providers', body) },
  testPaymentProvider(providerConfigId) { return api.post(`/platform/payments/providers/${providerConfigId}/test`) },
  listApiScopes() { return api.get('/platform/api-scopes') },
  listApiClients(params) { return api.getWithMeta('/platform/api-clients', params) },
  getApiClient(clientId) { return api.get(`/platform/api-clients/${clientId}`) },
  createApiClient(body) { return api.post('/platform/api-clients', body) },
  updateApiClient(clientId, body) { return api.patch(`/platform/api-clients/${clientId}`, body) },
  revokeApiClient(clientId) { return api.post(`/platform/api-clients/${clientId}/revoke`) },
  listSystemUsers(params) { return api.getWithMeta('/platform/users', params) },
  listUserOptions() { return api.get('/platform/users/options') },
  getSystemUser(userId) { return api.get(`/platform/users/${userId}`) },
  createSystemUser(body) { return api.post('/platform/users', body) },
  updateSystemUser(userId, body) { return api.patch(`/platform/users/${userId}`, body) },
  resetSystemUserPassword(userId) { return api.post(`/platform/users/${userId}/reset-password`, {}) },
  listAuditLogs(params) { return api.getWithMeta('/platform/audit-logs', params) },
  listApiClientActivity(params) { return api.getWithMeta('/platform/api-clients/activity', params) },
  postNotice(body) { return api.post('/platform/notices', body) },
  listNotices(params) { return api.getWithMeta('/platform/notices', params) },
}

export const tenantsApi = {
  me() { return api.get('/tenants/me') },
  updateMe(body) { return api.patch('/tenants/me', body) },
}

export const appointmentsApi = {
  list(params) { return api.getWithMeta('/appointments', params) },
  get(id) { return api.get(`/appointments/${id}`) },
  create(body) { return api.post('/appointments', body) },
  update(id, body) { return api.patch(`/appointments/${id}`, body) },
  updateStatus(id, status, reason, notes) {
    return api.patch(`/appointments/${id}/status`, { status, reason, notes })
  },
  staffAvailability(params) { return api.get('/appointments/staff-availability', params) },
}

export const staffingApi = {
  listServices(params) { return api.get('/staff-services', params) },
  assignService(body) { return api.post('/staff-services', body) },
  updateService(id, body) { return api.patch(`/staff-services/${id}`, body) },
  removeService(id) { return api.delete(`/staff-services/${id}`) },
  listSchedules(params) { return api.get('/staff-schedules', params) },
  createSchedule(body) { return api.post('/staff-schedules', body) },
  removeSchedule(id) { return api.delete(`/staff-schedules/${id}`) },
  listTimeOff(params) { return api.get('/staff-time-off', params) },
  createTimeOff(body) { return api.post('/staff-time-off', body) },
  cancelTimeOff(id) { return api.delete(`/staff-time-off/${id}`) },
}

export const bookingHoldsApi = {
  list(params) { return api.get('/booking-holds', params) },
  create(body) { return api.post('/booking-holds', body) },
  get(id) { return api.get(`/booking-holds/${id}`) },
  release(id) { return api.post(`/booking-holds/${id}/release`, {}) },
  sendStk(id, body) { return api.post(`/booking-holds/${id}/stk`, body) },
  payment(id) { return api.get(`/booking-holds/${id}/payment`) },
}

export const ordersApi = {
  list(params) { return api.getWithMeta('/orders', params) },
  get(id, params) { return api.get(`/orders/${id}`, params) },
  items(id, params) { return api.getWithMeta(`/orders/${id}/items`, params) },
  create(body) { return api.post('/orders', body) },
  updateStatus(id, body) { return api.patch(`/orders/${id}/status`, body) },
  release(id, body) { return api.post(`/orders/${id}/release`, body) },
  pickupScan(id, body) { return api.post(`/orders/${id}/pickup-scan`, body) },
  handoff(id, body) { return api.post(`/orders/${id}/handoff`, body) },
}

export const usersApi = {
  list(params) { return api.getWithMeta('/users', params) },
  get(userId) { return api.get(`/users/${userId}`) },
  create(body) { return api.post('/users', body) },
  update(userId, body) { return api.patch(`/users/${userId}`, body) },
  assignBranch(userId, branchId) { return api.post(`/users/${userId}/branches`, { branchId }) },
  removeBranch(userId, branchId) { return api.delete(`/users/${userId}/branches/${branchId}`) },
  deactivate(userId) { return api.delete(`/users/${userId}`) },
}

export const branchesApi = {
  list(params) { return api.getWithMeta('/branches', params) },
  get(id) { return api.get(`/branches/${id}`) },
  create(body) { return api.post('/branches', body) },
  update(id, body) { return api.patch(`/branches/${id}`, body) },
  deactivate(id) { return api.delete(`/branches/${id}`) },
}

export const servicesApi = {
  list(params) { return api.getWithMeta('/services', params) },
  get(id) { return api.get(`/services/${id}`) },
  create(body) { return api.post('/services', body) },
  update(id, body) { return api.patch(`/services/${id}`, body) },
  listCategories() { return api.get('/services/categories') },
  createCategory(body) { return api.post('/services/categories', body) },
  listByBranch(branchId) { return api.get(`/services/branch/${branchId}`) },
  assignBranch(serviceId, branchId, body) { return api.post(`/services/${serviceId}/branches/${branchId}`, body) },
  removeBranch(serviceId, branchId) { return api.delete(`/services/${serviceId}/branches/${branchId}`) },
}

export const customersApi = {
  list(params) { return api.getWithMeta('/customers', params) },
  get(id) { return api.get(`/customers/${id}`) },
  history(id, params) { return api.getWithMeta(`/customers/${id}/history`, params) },
  create(body) { return api.post('/customers', body) },
  update(id, body) { return api.patch(`/customers/${id}`, body) },
  reward(id, body) { return api.post(`/customers/${id}/reward`, body) },
}

export const catalogueApi = {
  list(params) { return api.getWithMeta('/catalogue', params) },
  get(id) { return api.get(`/catalogue/${id}`) },
  create(body) { return api.post('/catalogue', body) },
  update(id, body) { return api.patch(`/catalogue/${id}`, body) },
  deactivate(id) { return api.delete(`/catalogue/${id}`) },
}

export const inventoryApi = {
  listCategories() { return api.get('/inventory/categories') },
  createCategory(body) { return api.post('/inventory/categories', body) },
  listProducts(params) { return api.getWithMeta('/inventory/products', params) },
  getProduct(id) { return api.get(`/inventory/products/${id}`) },
  createProduct(body) { return api.post('/inventory/products', body) },
  updateProduct(id, body) { return api.patch(`/inventory/products/${id}`, body) },
  adjust(id, body) { return api.post(`/inventory/products/${id}/adjust`, body) },
  lowStock() { return api.get('/inventory/products/low-stock') },
  movements(params) { return api.getWithMeta('/inventory/movements', params) },
  listTransfers(params) { return api.getWithMeta('/inventory/transfers', params) },
  getTransfer(id) { return api.get(`/inventory/transfers/${id}`) },
  createTransfer(body) { return api.post('/inventory/transfers', body) },
  updateTransferStatus(id, body) { return api.patch(`/inventory/transfers/${id}/status`, body) },
}

export const paymentsApi = {
  listAccounts() { return api.get('/payments/accounts') },
  list(params) { return api.getWithMeta('/payments', params) },
  get(id) { return api.get(`/payments/${id}`) },
    receipt(id) { return api.get(`/payments/${id}/receipt`) },
  create(body) { return api.post('/payments', body) },
  listExceptions(params) { return api.getWithMeta('/payments/exceptions', params) },
  resolveException(id, body) { return api.post(`/payments/exceptions/${id}/resolve`, body) },
}

export const promotionsApi = {
  list(params) { return api.getWithMeta('/promotions', params) },
  get(id) { return api.get(`/promotions/${id}`) },
  stats(id) { return api.get(`/promotions/${id}/stats`) },
  create(body) { return api.post('/promotions', body) },
  update(id, body) { return api.patch(`/promotions/${id}`, body) },
}

export const reviewsApi = {
  list(params) { return api.getWithMeta('/reviews', params) },
  respond(id, body) { return api.patch(`/reviews/${id}`, body) },
}

export async function downloadCsv(path, params = {}, filename = 'report.csv') {
  const url = new URL(`${BASE}${path}`, window.location.origin)
  Object.entries({ ...params, format: 'csv' }).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v)
  })
  const headers = {}
  if (authState.accessToken) headers.Authorization = `Bearer ${authState.accessToken}`
  const res = await fetch(url.toString(), { headers })
  if (!res.ok) throw new ApiError(res.status, 'Could not download report')
  const blob = await res.blob()
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`
  link.click()
  URL.revokeObjectURL(link.href)
}

export const staffIdApi = {
  listCards(params) { return api.getWithMeta('/staff/id-cards', params) },
  getCard(userId) { return api.get(`/staff/${userId}/id-card`) },
  issue(userId, body = {}) { return api.post(`/staff/${userId}/id-card/issue`, body) },
  regenerate(userId) { return api.post(`/staff/${userId}/id-card/regenerate-qr`, {}) },
  deactivate(userId, body = {}) { return api.post(`/staff/${userId}/id-card/deactivate`, body) },
}

export const devicesApi = {
  list(params) { return api.getWithMeta('/devices', params) },
  get(deviceId, params) { return api.get(`/devices/${deviceId}`, params) },
  provision(body, params) { return api.post('/devices', body, { params }) },
  revoke(deviceId, params) { return api.post(`/devices/${deviceId}/revoke`, {}, { params }) },
}

export async function deviceCall(path, { method = 'POST', body, deviceKey, deviceSecret } = {}) {
  const url = new URL(`${BASE}${path}`, window.location.origin)
  const res = await fetch(url.toString(), {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Device-Key': deviceKey,
      'X-Device-Secret': deviceSecret,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const json = await res.json().catch(() => null)
  if (!res.ok) {
    const msg =
      json?.error?.details?.[0]?.message ??
      json?.error?.message ??
      json?.message ??
      'Device request failed'
    throw new ApiError(res.status, msg, json?.error?.code ?? null)
  }
  return json?.data ?? json
}

export const attendanceApi = {
  listShifts(params) { return api.getWithMeta('/attendance/shifts', params) },
  getShift(shiftId) { return api.get(`/attendance/shifts/${shiftId}`) },
  editShift(shiftId, body) { return api.patch(`/attendance/shifts/${shiftId}`, body) },
  me() { return api.get('/attendance/me') },
  clockIn(body) { return api.post('/attendance/me/clock-in', body) },
  clockOut() { return api.post('/attendance/me/clock-out', {}) },
  toggleBreak(body) { return api.post('/attendance/me/break', body) },
  floor() { return api.get('/attendance/floor') },
}

export const inboxApi = {
  list(params) { return api.getWithMeta('/notifications/inbox', params) },
  compose(body) { return api.post('/notifications/inbox', body) },
  markRead(messageId) { return api.post(`/notifications/inbox/${messageId}/read`, {}) },
}

export const publicApi = {
  getRating(token) { return api.get(`/public/rating/${token}`) },
  submitRating(token, body) { return api.post(`/public/rating/${token}`, body) },
  confirmOrder(token, body) { return api.post(`/public/rating/${token}/confirm`, body) },
  chatInfo(slug) { return api.get(`/public/chat/${slug}`) },
  startChat(slug, body) { return api.post(`/public/chat/${slug}/session`, body) },
  chatMessages(slug, sessionToken, params) {
    return api.get(`/public/chat/${slug}/messages`, params, { headers: { 'X-Chat-Token': sessionToken } })
  },
  sendChat(slug, sessionToken, body) {
    return api.post(`/public/chat/${slug}/messages`, body, { headers: { 'X-Chat-Token': sessionToken } })
  },
  catalogue(slug) { return api.get(`/public/catalogue/${slug}`) },
  getCheckout(token) { return api.get(`/public/checkout/${encodeURIComponent(sanitizePublicToken(token))}`) },
  startCheckout(token, body) { return api.post(`/public/checkout/${encodeURIComponent(sanitizePublicToken(token))}/pay`, body) },
  checkoutStatus(token) { return api.get(`/public/checkout/${encodeURIComponent(sanitizePublicToken(token))}/status`) },
}

export const conversationsApi = {
  list(params) { return api.getWithMeta('/conversations', params) },
  get(id, params) { return api.get(`/conversations/${id}`, params) },
  reply(id, body) { return api.post(`/conversations/${id}/messages`, { body }) },
  handoff(id, takeOver) { return api.post(`/conversations/${id}/handoff`, { takeOver }) },
  channels() { return api.get('/conversations/channels') },
  saveWhatsapp(body) { return api.post('/conversations/channels/whatsapp', body) },
  saveWebsite(body) { return api.post('/conversations/channels/website', body) },
}

export const aiApi = {
  activity(params) { return api.getWithMeta('/ai/activity', params) },
  status() { return api.get('/ai/status') },
  platformStatus() { return api.get('/ai/platform/status') },
  platformActivity(params) { return api.getWithMeta('/ai/platform/activity', params) },
  platformTenants(params) { return api.getWithMeta('/ai/platform/tenants', params) },
  platformHandoffs(params) { return api.getWithMeta('/ai/platform/handoffs', params) },
  updateTenantAi(tenantId, body) { return api.patch(`/ai/platform/tenants/${tenantId}`, body) },
  getConfig() { return api.get('/ai/config') },
  updateConfig(body) { return api.patch('/ai/config', body) },
}

export default api
