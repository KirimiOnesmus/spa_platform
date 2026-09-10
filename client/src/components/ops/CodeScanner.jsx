import { useEffect, useRef, useState } from 'react'
import { RiCameraLine, RiCameraOffLine } from 'react-icons/ri'
import Button from '../ui/Button'
import { Input } from '../ui/FormField'

const SCAN_COOLDOWN_MS = 1800
/** Product / dispatch / transfer scans — keep barcodes. Attendance kiosk passes qr_code only. */
export const PRODUCT_SCAN_FORMATS = ['qr_code', 'ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'codabar', 'itf']
const DETECT_FORMATS = PRODUCT_SCAN_FORMATS

function canDetectBarcodes() {
  return typeof window !== 'undefined' && 'BarcodeDetector' in window
}

export default function CodeScanner({
  onCode,
  disabled = false,
  placeholder = 'Product code or SKU',
  scanLabel = 'Scan product to add',
  autoStart = false,
  hideManual = false,
  formats = DETECT_FORMATS,
}) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const rafRef = useRef(0)
  const detectorRef = useRef(null)
  const lastRef = useRef({ value: '', at: 0 })
  const busyRef = useRef(false)
  const onCodeRef = useRef(onCode)
  const disabledRef = useRef(disabled)
  const [cameraOn, setCameraOn] = useState(false)
  const [cameraError, setCameraError] = useState(null)
  const [typed, setTyped] = useState('')
  const [lastAccepted, setLastAccepted] = useState('')
  const [locked, setLocked] = useState(false)

  useEffect(() => { onCodeRef.current = onCode }, [onCode])
  useEffect(() => { disabledRef.current = disabled }, [disabled])

  function accept(raw) {
    const value = String(raw || '').trim()
    if (!value || disabledRef.current || busyRef.current) return false
    const now = Date.now()
    if (now - lastRef.current.at < SCAN_COOLDOWN_MS) return false
    lastRef.current = { value, at: now }
    busyRef.current = true
    setLocked(true)
    setLastAccepted(value)
    onCodeRef.current(value)
    window.setTimeout(() => {
      busyRef.current = false
      setLocked(false)
    }, SCAN_COOLDOWN_MS)
    return true
  }

  async function startCamera() {
    setCameraError(null)
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('This device does not expose a camera. Enter the code instead.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }
      if (canDetectBarcodes()) {
        try {
          detectorRef.current = new window.BarcodeDetector({ formats })
        } catch {
          detectorRef.current = new window.BarcodeDetector()
        }
      }
      setCameraOn(true)
    } catch (err) {
      setCameraError(err?.name === 'NotAllowedError'
        ? 'Camera access was blocked. Allow the camera, or enter the code.'
        : 'Could not open the camera. Enter the code instead.')
      setCameraOn(false)
    }
  }

  function stopCamera() {
    if (rafRef.current) window.cancelAnimationFrame(rafRef.current)
    rafRef.current = 0
    detectorRef.current = null
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    setCameraOn(false)
  }

  useEffect(() => {
    if (!cameraOn) return undefined
    const video = videoRef.current
    let active = true

    async function tick() {
      if (!active) return
      if (!disabledRef.current && !busyRef.current && detectorRef.current && video?.readyState >= 2) {
        try {
          const codes = await detectorRef.current.detect(video)
          const first = codes?.[0]?.rawValue
          if (first) accept(first)
        } catch {
          // Detector can throw if the frame is not ready; keep the loop alive.
        }
      }
      rafRef.current = window.requestAnimationFrame(tick)
    }

    rafRef.current = window.requestAnimationFrame(tick)
    return () => {
      active = false
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current)
    }
  }, [cameraOn])

  useEffect(() => () => stopCamera(), [])

  useEffect(() => {
    if (autoStart) startCamera()
    // Mount-only: start the camera when this scanner is dedicated hardware.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart])

  function submitTyped(event) {
    event.preventDefault()
    if (accept(typed)) setTyped('')
  }

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
        <div className="relative aspect-[16/10] bg-slate-950">
          <video
            ref={videoRef}
            className={`h-full w-full object-cover ${cameraOn ? 'block' : 'hidden'}`}
            playsInline
            muted
          />
          {!cameraOn && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center">
              <RiCameraLine className="text-3xl text-slate-500" />
              <p className="text-sm font-semibold text-white">Scan barcode</p>
              <p className="text-xs text-slate-500">{scanLabel}</p>
            </div>
          )}
          {cameraOn && locked && (
            <div className="absolute inset-x-0 bottom-0 bg-indigo-600/90 px-4 py-2 text-center text-xs font-semibold text-[#fff]">
              Recorded {lastAccepted}. Hold still.
            </div>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-slate-800 px-4 py-3">
          {cameraOn ? (
            <Button type="button" size="sm" variant="secondary" icon={RiCameraOffLine} onClick={stopCamera}>
              Stop camera
            </Button>
          ) : (
            <Button type="button" size="sm" icon={RiCameraLine} onClick={startCamera} disabled={disabled}>
              Use camera
            </Button>
          )}
          <p className="text-[11px] text-slate-500">
            {canDetectBarcodes()
              ? 'One code is recorded per scan. The next scan waits until this one is stored.'
              : 'Live decode needs a Chromium browser. Enter the code below, or switch browser to scan.'}
          </p>
        </div>
      </div>
      {cameraError && <p className="text-sm text-red-400">{cameraError}</p>}
      {!hideManual && (
        <>
          <div className="flex items-center gap-3 text-[11px] uppercase tracking-[0.18em] text-slate-500">
            <span className="h-px flex-1 bg-slate-800" />
            or enter the code
            <span className="h-px flex-1 bg-slate-800" />
          </div>
          <form className="flex gap-2" onSubmit={submitTyped}>
            <Input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={placeholder}
              autoComplete="off"
              disabled={disabled}
            />
            <Button type="submit" variant="secondary" disabled={disabled || !typed.trim()}>Add</Button>
          </form>
        </>
      )}
    </div>
  )
}
