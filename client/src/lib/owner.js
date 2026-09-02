import { useEffect } from 'react'

export function unwrapList(res) {
  if (Array.isArray(res)) return res
  if (Array.isArray(res?.data)) return res.data
  return []
}

export function money(value) {
  const num = Number(value ?? 0)
  return `KES ${num.toLocaleString('en-KE', { maximumFractionDigits: 0 })}`
}

export function initials(name = '') {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || '?'
}

export function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10)
  return date.toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function formatTime(value) {
  if (!value) return '—'
  return String(value).slice(0, 5)
}

export function formatClock(value) {
  const raw = String(value || '').slice(0, 5)
  const [hourStr, minuteStr] = raw.split(':')
  const hour = Number(hourStr)
  const minute = Number(minuteStr)
  if (!Number.isFinite(hour)) return raw || '—'
  const suffix = hour >= 12 ? 'PM' : 'AM'
  const display = ((hour + 11) % 12) + 1
  return `${display}:${String(Number.isFinite(minute) ? minute : 0).padStart(2, '0')} ${suffix}`
}

export function greeting() {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

export function todayLabel() {
  return new Date().toLocaleDateString('en-KE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Africa/Nairobi',
  })
}

export function labelize(value) {
  return String(value || '').replace(/_/g, ' ')
}

export function todayIso() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Nairobi' })
}

export function addDaysIso(iso, days) {
  const base = iso || todayIso()
  const date = new Date(`${base}T12:00:00+03:00`)
  date.setDate(date.getDate() + Number(days || 0))
  return date.toLocaleDateString('en-CA', { timeZone: 'Africa/Nairobi' })
}

export function dateIso(value) {
  if (!value) return todayIso()
  const raw = String(value)
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10)
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return todayIso()
  return date.toLocaleDateString('en-CA', { timeZone: 'Africa/Nairobi' })
}

export function publicBookingRef(appointmentId) {
  const hex = String(appointmentId || '').replace(/-/g, '').slice(0, 6).toUpperCase()
  return hex ? `RB-${hex}` : '—'
}

export function nowTime() {
  const now = new Date()
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}

export const PACKAGE_TYPES = [
  { value: 'wedding', label: 'Wedding' },
  { value: 'ruracio', label: 'Ruracio' },
  { value: 'bridal_shower', label: 'Bridal shower' },
  { value: 'birthday', label: 'Birthday' },
  { value: 'corporate', label: 'Corporate' },
  { value: 'other', label: 'Other' },
]

export function useAutoRefresh(fn, ms = 8000, enabled = true) {
  useEffect(() => {
    if (!enabled) return undefined
    const id = window.setInterval(() => { fn() }, ms)
    return () => window.clearInterval(id)
  }, [fn, ms, enabled])
}

export function readPhotoFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read photo'))
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        const size = 256
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        const scale = Math.max(size / img.width, size / img.height)
        const w = img.width * scale
        const h = img.height * scale
        ctx.fillStyle = '#f4f1ea'
        ctx.fillRect(0, 0, size, size)
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h)
        resolve(canvas.toDataURL('image/jpeg', 0.72))
      }
      img.onerror = () => reject(new Error('Invalid image'))
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}

export function readCoverImage(file, maxSize = 720) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read image'))
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height))
        canvas.width = Math.max(1, Math.round(img.width * scale))
        canvas.height = Math.max(1, Math.round(img.height * scale))
        const ctx = canvas.getContext('2d')
        ctx.fillStyle = '#f4f1ea'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        let quality = 0.68
        let data = canvas.toDataURL('image/jpeg', quality)
        while (data.length > 180000 && quality > 0.42) {
          quality -= 0.08
          data = canvas.toDataURL('image/jpeg', quality)
        }
        resolve(data)
      }
      img.onerror = () => reject(new Error('Invalid image'))
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}

export function printHtml(title, html) {
  const popup = window.open('', '_blank', 'width=900,height=1100')
  if (!popup) return
  popup.document.write(`<!doctype html><html><head><title>${title}</title>
    <style>
      body { font-family: Inter, system-ui, sans-serif; color: #111; margin: 24px; }
      h1 { font-size: 20px; margin: 0 0 8px; }
      table { width: 100%; border-collapse: collapse; margin-top: 16px; }
      th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #e5e7eb; font-size: 13px; }
      th { color: #64748b; font-size: 11px; letter-spacing: .08em; text-transform: uppercase; }
      @media print { button { display: none; } }
    </style></head><body>${html}<script>window.onload = () => window.print()</script></body></html>`)
  popup.document.close()
}
