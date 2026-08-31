/** Normalize mixed snake_case / camelCase records from the platform API. */

export function tenantIdOf(tenant) {
  return tenant?.tenant_id ?? tenant?.tenantId ?? ''
}
