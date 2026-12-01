import { useEffect, useState } from 'react'
import { useTheme } from '../../stores/theme'
import source from '../../assets/logo.png'

const cache = { light: null, dark: null, 'dark-cool': null }

function luma(r, g, b) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function recastLogo(img, theme) {
  const canvas = document.createElement('canvas')
  canvas.width = img.naturalWidth
  canvas.height = img.naturalHeight
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(img, 0, 0)

  const frame = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const data = frame.data
  const ink = theme !== 'light' ? [236, 230, 224] : [26, 22, 20]

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const a = data[i + 3]
    if (a === 0) continue

    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    const chroma = max - min
    const lum = luma(r, g, b)

    // Black canvas and the face silhouette are negative space.
    // They become the page colour in both themes.
    if (chroma < 24 && lum < 30) {
      data[i + 3] = 0
      continue
    }

    if (chroma < 24 && lum < 48) {
      data[i + 3] = Math.round(a * ((lum - 14) / 34))
    }

    const isPink = r > 150 && r >= g + 8 && r >= b - 10 && chroma >= 28
    if (isPink) continue

    // Cool gray wordmark and tagline flip with the theme. Pink stays pink.
    if (chroma < 48 && lum >= 30) {
      data[i] = ink[0]
      data[i + 1] = ink[1]
      data[i + 2] = ink[2]
    }
  }

  ctx.putImageData(frame, 0, 0)
  return canvas.toDataURL('image/png')
}

export default function ThemedLogo({ alt = 'Beauty House', className = '' }) {
  const { theme } = useTheme()
  const [src, setSrc] = useState(cache[theme] || source)

  useEffect(() => {
    if (cache[theme]) {
      setSrc(cache[theme])
      return
    }

    let cancelled = false
    const img = new Image()
    img.onload = () => {
      if (cancelled) return
      try {
        const recast = recastLogo(img, theme)
        cache[theme] = recast
        setSrc(recast)
      } catch {
        setSrc(source)
      }
    }
    img.onerror = () => {
      if (!cancelled) setSrc(source)
    }
    img.src = source

    return () => { cancelled = true }
  }, [theme])

  return (
    <img
      src={src}
      alt={alt}
      className={`login-logo ${className}`}
    />
  )
}
