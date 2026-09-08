const URL_RE = /https?:\/\/[^\s<>"']+/gi

export function splitLinkified(text) {
  const raw = String(text || '')
  const parts = []
  let lastIndex = 0
  const re = new RegExp(URL_RE.source, 'gi')
  let match
  while ((match = re.exec(raw))) {
    if (match.index > lastIndex) {
      parts.push({ type: 'text', value: raw.slice(lastIndex, match.index) })
    }
    const href = match[0].replace(/[.,;:!?)]+$/g, '')
    const trailing = match[0].slice(href.length)
    parts.push({ type: 'link', value: href, href })
    if (trailing) parts.push({ type: 'text', value: trailing })
    lastIndex = match.index + match[0].length
  }
  if (lastIndex < raw.length) {
    parts.push({ type: 'text', value: raw.slice(lastIndex) })
  }
  return parts
}

export function checkoutHrefFromText(text) {
  const match = String(text || '').match(/https?:\/\/[^\s]+\/pay\/[a-fA-F0-9]+/i)
  if (!match) return null
  return match[0].replace(/[.,;:!?)]+$/g, '')
}
