const ROLE_CAPTION = {
  SYSTEM_ADMIN: 'Platform',
  OWNER: 'Owner',
  MANAGER: 'Manager',
  DISPATCH: 'Dispatch officer',
  STAFF: 'Staff',
}

function looksLikeId(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(value || '').trim())
}

export default function BrandLockup({ role, tenantName, compact = false }) {
  const caption = ROLE_CAPTION[role]
  const raw = String(tenantName || '').trim()
  const name = !raw || looksLikeId(raw) ? (role === 'SYSTEM_ADMIN' ? 'SPA System' : 'SPA') : raw

  return (
    <div className="min-w-0">
      <p className={`brand-wordmark ${compact ? 'brand-wordmark-sm' : ''}`} title={name}>
        {name}
      </p>
      {caption ? <p className="brand-caption">{caption}</p> : null}
    </div>
  )
}
