import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

export const DASHBOARD_PAGE_SIZE = 9

/** Loads one filtered page from an API that returns { data, meta }. */
export function useServerList(fetchPage, filters = {}, mapRows = (rows) => rows) {
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState([])
  const [meta, setMeta] = useState({ total: 0, page: 1, pages: 1, limit: DASHBOARD_PAGE_SIZE })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)
  const mapRowsRef = useRef(mapRows)
  mapRowsRef.current = mapRows
  const filterKey = JSON.stringify(Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== '' && value !== undefined && value !== null)))
  const stableFilters = useMemo(() => JSON.parse(filterKey), [filterKey])

  useEffect(() => {
    setPage(1)
  }, [filterKey])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    fetchPage({ ...stableFilters, page, limit: DASHBOARD_PAGE_SIZE })
      .then((result) => {
        if (!active) return
        const data = Array.isArray(result) ? result : Array.isArray(result?.data) ? result.data : []
        const responseMeta = result?.meta || {}
        const total = Number(responseMeta.total ?? data.length)
        const limit = DASHBOARD_PAGE_SIZE
        const pages = Math.max(1, Number(responseMeta.pages) || Math.ceil(total / limit))
        setRows(mapRowsRef.current(data))
        setMeta({ ...responseMeta, total, limit, pages, page: Number(responseMeta.page) || page })
      })
      .catch((loadError) => {
        if (!active) return
        setRows([])
        setMeta({ total: 0, limit: DASHBOARD_PAGE_SIZE, pages: 1, page })
        setError(loadError)
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [fetchPage, stableFilters, page, reloadKey])

  const reload = useCallback(() => setReloadKey((value) => value + 1), [])
  const pagination = useMemo(() => ({
    page: meta.page,
    pages: meta.pages,
    total: meta.total,
    onPageChange: setPage,
  }), [meta.page, meta.pages, meta.total])

  return { rows, meta, loading, error, setError, page, setPage, pagination, reload }
}
