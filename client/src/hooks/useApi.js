/**
 * useApi — a minimal data-fetching hook.
 *
 * Usage:
 *   const { data, loading, error, refetch } = useApi(
 *     () => appointmentsApi.list({ date: today }),
 *     [today]   // deps — refetch when these change
 *   )
 *
 * Returns:
 *   data    — the resolved value, or null while loading / on error
 *   loading — boolean
 *   error   — Error | null
 *   refetch — call to manually re-run the fetch
 */

import { useState, useEffect, useCallback, useRef } from 'react'

export function useApi(fetcher, deps = []) {
  const [data,    setData]    = useState(null)
  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState(null)

  // Prevent stale closures from clobbering state after unmount
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  const run = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await fetcher()
      if (mounted.current) setData(result)
    } catch (err) {
      if (mounted.current) setError(err)
    } finally {
      if (mounted.current) setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  useEffect(() => { run() }, [run])

  return { data, loading, error, refetch: run }
}
