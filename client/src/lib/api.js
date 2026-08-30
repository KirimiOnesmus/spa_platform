/**
 * API client.
 *
 * Access tokens are memory-only. Refresh tokens are persisted so a hard
 * browser refresh can restore the authenticated session without exposing the
 * access token to localStorage.
 */

// VITE_API_BASE_URL is the API root without the version segment. Relative by
// default so dev requests flow through the Vite proxy.
const API_ROOT = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '')
const BASE = `${API_ROOT}/v1`
const REFRESH_STORAGE_KEY = 'spa.refreshToken'

let _accessToken = null
let _refreshToken = null
let _refreshPromise = null
let _onUnauthenticated = null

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
  return _refreshToken ?? readStoredRefreshToken()
}

export function setTokens({ accessToken, refreshToken }) {
  _accessToken = accessToken ?? null
  if (refreshToken !== undefined) {
    _refreshToken = refreshToken ?? null
    writeStoredRefreshToken(_refreshToken)
  } else if (!_refreshToken) {
    _refreshToken = readStoredRefreshToken()
  }
}

export function clearTokens() {
  _accessToken = null
  _refreshToken = null
  writeStoredRefreshToken(null)
}

export function setUnauthenticatedHandler(fn) {
  _onUnauthenticated = fn
}

async function silentRefresh() {
  const refreshToken = getRefreshToken()
  if (!refreshToken) return false
  if (_refreshPromise) return _refreshPromise

  _refreshPromise = (async () => {
    try {
      const res = await fetch(`${BASE}/auth/token/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      })
      if (!res.ok) return false
      const json = await res.json().catch(() => null)
      const data = json?.data ?? json
      if (!data?.accessToken || !data?.refreshToken) return false

      setTokens({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
      })
      return true
    } catch {
      return false
    } finally {
      _refreshPromise = null
    }
  })()

  return _refreshPromise
}

export async function restoreAccessToken() {
  if (_accessToken) return true
  return silentRefresh()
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
  if (_accessToken) headers.Authorization = `Bearer ${_accessToken}`

  const res = await fetch(url.toString(), {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })

  if (res.status === 401 && !retried) {
    const refreshed = await silentRefresh()
    if (refreshed) return request(path, options, true)
    clearTokens()
    _onUnauthenticated?.()
    throw new ApiError(401, 'Session expired')
  }

  const json = await res.json().catch(() => null)
  if (!res.ok) {
    const msg = json?.error?.message ?? json?.message ?? 'Request failed'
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
  getDashboard(params) { return api.get('/reports/dashboard', params) },
  getAppointmentSummary(params) { return api.get('/reports/appointments/summary', params) },
  getRevenueSummary(params) { return api.get('/reports/revenue/summary', params) },
  getCustomerSummary(params) { return api.get('/reports/customers/summary', params) },
  getPlatformTenants(params) { return api.get('/reports/platform/tenants', params) },
}

export const platformApi = {
  getPlatformSettings() { return api.get('/platform/settings') },
  updatePlatformSettings(settings) { return api.patch('/platform/settings', { settings }) },
  listTenants(params) { return api.getWithMeta('/platform/tenants', params) },
  getTenant(tenantId) { return api.get(`/platform/tenants/${tenantId}`) },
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
  listApiClients(params) { return api.get('/platform/api-clients', params) },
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
}

export const appointmentsApi = {
  list(params) { return api.get('/appointments', params) },
  get(id) { return api.get(`/appointments/${id}`) },
  updateStatus(id, status) { return api.patch(`/appointments/${id}/status`, { status }) },
}

export const ordersApi = {
  list(params) { return api.get('/orders', params) },
}

export const usersApi = {
  list(params) { return api.getWithMeta('/users', params) },
  get(userId) { return api.get(`/users/${userId}`) },
}

export const branchesApi = {
  list(params) { return api.getWithMeta('/branches', params) },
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
  get(deviceId) { return api.get(`/devices/${deviceId}`) },
  provision(body) { return api.post('/devices', body) },
  revoke(deviceId) { return api.post(`/devices/${deviceId}/revoke`, {}) },
}

export const attendanceApi = {
  listShifts(params) { return api.getWithMeta('/attendance/shifts', params) },
  getShift(shiftId) { return api.get(`/attendance/shifts/${shiftId}`) },
  editShift(shiftId, body) { return api.patch(`/attendance/shifts/${shiftId}`, body) },
}

export default api
