export function sanitizePublicToken(raw) {
  const value = String(raw || '').trim()
  const stripped = value.replace(/[.,;:!?)"']+$/g, '')
  if (/^[a-fA-F0-9]{64}$/.test(stripped)) return stripped.toLowerCase()
  const hexOnly = value.replace(/[^a-fA-F0-9]/g, '').toLowerCase()
  return hexOnly.length === 64 ? hexOnly : stripped.toLowerCase()
}

export function publicLinkError(err, fallback = 'This link is invalid or has expired') {
  const raw = err?.message || ''
  if (/hexadecimal|must only contain|Validation failed/i.test(raw)) {
    return 'This payment link is invalid or has expired. Ask the salon for a new one in chat.'
  }
  return raw || fallback
}
