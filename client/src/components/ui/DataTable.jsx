import { useEffect, useId, useMemo, useState } from 'react'
import { ChevronDown, Search } from 'lucide-react'
import Button from './Button'
import Skeleton from './Skeleton'

const TITLE_RE = /\b(name|customer|tenant|staff|product|service|user|actor|scanner|title|member|order)\b/
const VALUE_RE = /\b(amount|price|total|stock|available|qty|quantity|revenue|bookings)\b/
const STATUS_RE = /\b(status|state|outcome)\b/
const META_RE = /\b(date|when|due|time|created|updated|since|last seen|clock|latency)\b/
const ID_RE = /^(id|ref|sku|code|payment)$/i

function hay(col) {
  return `${col.key || ''} ${col.label || ''}`.toLowerCase()
}

function isImageCol(col) {
  return !col.label && /image|photo/.test(hay(col))
}

function isActionCol(col) {
  if (col.mobileSlot === 'actions' || col.key === 'actions') return true
  return col.label === '' && !isImageCol(col)
}

function classifyCol(col, index) {
  if (col.priority && col.mobileSlot) {
    return { align: col.align || 'left', ...col }
  }
  const h = hay(col)
  let priority = col.priority
  let slot = col.mobileSlot
  let align = col.align

  if (isActionCol(col)) {
    priority = priority || 'primary'
    slot = slot || 'actions'
  } else if (isImageCol(col)) {
    priority = priority || 'secondary'
    slot = slot || 'expand'
  } else if (ID_RE.test(String(col.key || '')) || h === 'ref' || h.includes('device key')) {
    priority = priority || 'supporting'
    slot = slot || 'expand'
  } else if (VALUE_RE.test(h) || align === 'right') {
    priority = priority || 'primary'
    slot = slot || 'value'
    align = align || 'right'
  } else if (STATUS_RE.test(h)) {
    priority = priority || 'primary'
    slot = slot || 'status'
  } else if (TITLE_RE.test(h)) {
    priority = priority || 'primary'
    slot = slot || 'title'
  } else if (META_RE.test(h)) {
    priority = priority || 'secondary'
    slot = slot || 'meta'
  } else {
    priority = priority || (index <= 2 ? 'secondary' : 'supporting')
    slot = slot || 'expand'
  }

  return { ...col, priority, mobileSlot: slot, align: align || 'left' }
}

function normalizeCols(cols) {
  const next = (cols || []).map((col, index) => classifyCol(col, index))
  if (!next.some((col) => col.mobileSlot === 'title')) {
    const candidate = next.find((col) => col.label && !['actions', 'value', 'status'].includes(col.mobileSlot))
    if (candidate) candidate.mobileSlot = 'title'
  }
  return next
}

function cellValue(col, row) {
  if (col.render) return col.render(row)
  const value = row[col.key]
  if (value == null || value === '') return '—'
  return value
}

function colClass(col) {
  const align = col.align === 'right' ? 'text-right' : 'text-left'
  const hide = col.priority === 'supporting' || col.priority === 'admin'
    ? '@max-[1023px]/table:hidden'
    : ''
  return `${align} ${hide}`.trim()
}

export function TableShell({ title, action, search, onSearch, searchPlaceholder = 'Search…', children }) {
  return (
    <div className="@container/table workspace-table-shell dashboard-card overflow-hidden">
      {(title || action || search !== undefined) && (
        <div className="px-4 py-3 sm:px-5 sm:py-4 border-b border-slate-800 flex items-center gap-3 flex-wrap">
          {title && <h3 className="font-semibold text-white flex-1 min-w-0">{title}</h3>}
          {search !== undefined && (
            <div className="relative w-full sm:w-auto sm:flex-1 min-w-[12rem] max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500 pointer-events-none" strokeWidth={1.5} aria-hidden="true" />
              <input
                type="search"
                placeholder={searchPlaceholder}
                value={search}
                onChange={(e) => onSearch?.(e.target.value)}
                className="workspace-table-search w-full min-h-11 pl-9 pr-3 rounded-lg bg-slate-950/40 border border-slate-700 text-sm text-slate-200 placeholder:text-slate-600 focus:border-transparent focus:ring-1 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>
          )}
          {action}
        </div>
      )}
      <div className="@max-[649px]/table:overflow-visible overflow-x-auto">
        {children}
      </div>
    </div>
  )
}

function DesktopTable({ cols, rows, emptyLabel, onRowClick }) {
  return (
    <table className="w-full text-sm hidden @min-[650px]/table:table">
      <thead>
        <tr className="border-b border-slate-800">
          {cols.map((c) => (
            <th
              key={c.key}
              scope="col"
              className={`px-5 py-3 text-xs font-semibold uppercase tracking-widest text-slate-500 ${colClass(c)}`}
            >
              {c.label || <span className="sr-only">Actions</span>}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-800">
        {rows.length === 0 ? (
          <tr>
            <td colSpan={cols.length} className="px-5 py-10 text-center text-slate-600 text-sm">
              {emptyLabel}
            </td>
          </tr>
        ) : rows.map((row, i) => (
          <tr
            key={row.id ?? rowIdentity(row, i)}
            className={`hover:bg-slate-800/40 transition-colors ${onRowClick ? 'cursor-pointer' : ''}`}
            onClick={onRowClick ? (e) => {
              if (e.target.closest('button, a, input, select, textarea, label')) return
              onRowClick(row)
            } : undefined}
          >
            {cols.map((c) => (
              <td key={c.key} className={`px-5 py-3.5 text-slate-300 ${colClass(c)}`}>
                {cellValue(c, row)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function MobileRow({ cols, row, index, expanded, onToggle, onRowClick, panelId }) {
  const title = cols.find((c) => c.mobileSlot === 'title')
  const value = cols.find((c) => c.mobileSlot === 'value')
  const status = cols.find((c) => c.mobileSlot === 'status')
  const meta = cols.find((c) => c.mobileSlot === 'meta')
  const actions = cols.filter((c) => c.mobileSlot === 'actions')
  const extra = cols.filter((c) => c !== title && c !== value && c !== status && c !== meta && c.mobileSlot !== 'actions')
  const canExpand = extra.length > 0 || Boolean(onRowClick) || actions.length > 0

  function toggle(event) {
    event.stopPropagation()
    if (canExpand) onToggle()
  }

  return (
    <article className="border-b border-slate-800 last:border-b-0">
      <div className="flex items-stretch gap-1">
        <div
          className={`flex-1 min-w-0 px-4 py-3 text-left min-h-11 ${canExpand ? 'cursor-pointer' : ''}`}
          onClick={canExpand ? (event) => {
            if (event.target.closest('button, a, input, select, textarea, label')) return
            toggle(event)
          } : undefined}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 text-sm font-medium text-slate-100 break-words">
              {title ? cellValue(title, row) : `Record ${index + 1}`}
            </div>
            {value && (
              <div className="shrink-0 text-sm font-semibold text-right text-slate-200 tabular-nums">
                {cellValue(value, row)}
              </div>
            )}
          </div>
          {(status || meta) && (
            <div className="mt-2 flex items-center justify-between gap-3">
              <div className="min-w-0 text-xs text-slate-400">{status ? cellValue(status, row) : null}</div>
              {meta && (
                <div className="shrink-0 text-xs text-slate-500 text-right">
                  <span className="sr-only">{meta.label}: </span>
                  {meta.label ? <span className="text-slate-600">{meta.label} </span> : null}
                  {cellValue(meta, row)}
                </div>
              )}
            </div>
          )}
        </div>
        {canExpand && (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={panelId}
            aria-label={expanded ? 'Hide details' : 'Show details'}
            onClick={toggle}
            className="shrink-0 grid place-items-center w-11 min-h-11 text-slate-500 hover:text-slate-300"
          >
              <ChevronDown className={`h-4 w-4 transition-transform duration-200 motion-reduce:transition-none ${expanded ? 'rotate-180' : ''}`} strokeWidth={1.5} />
          </button>
        )}
      </div>
      {canExpand && (
        <div
          id={panelId}
          className={`grid motion-reduce:transition-none transition-[grid-template-rows] duration-200 ${expanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
        >
          <div className="overflow-hidden">
            <div className="px-4 pb-4 pt-1 space-y-3 border-t border-slate-800/80 bg-slate-950/30">
              {extra.length > 0 && (
                <dl className="grid gap-2.5">
                  {extra.map((col) => (
                    <div key={col.key} className="flex items-start justify-between gap-4">
                      <dt className="text-[11px] font-semibold uppercase tracking-widest text-slate-500 pt-0.5">
                        {col.label || col.key}
                      </dt>
                      <dd className="text-sm text-slate-200 text-right min-w-0 break-words">{cellValue(col, row)}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {(onRowClick || actions.length > 0) && (
                <div className="flex flex-wrap items-center gap-2">
                  {onRowClick && (
                    <Button size="sm" onClick={(event) => { event.stopPropagation(); onRowClick(row) }}>
                      View
                    </Button>
                  )}
                  {actions.map((col) => (
                    <div key={col.key} onClick={(event) => event.stopPropagation()}>
                      {cellValue(col, row)}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </article>
  )
}

function rowIdentity(row, index) {
  return String(row.id ?? row.user_id ?? row.userId ?? row.tenant_id ?? index)
}

export function Table({ cols, rows, emptyLabel = 'No records found.', onRowClick, pageSize = 9, pagination }) {
  const baseId = useId()
  const normalized = useMemo(() => normalizeCols(cols), [cols])
  const [openId, setOpenId] = useState(null)
  const [page, setPage] = useState(1)
  const safePageSize = Math.max(1, Number(pageSize) || 9)
  const pages = pagination ? Math.max(1, Number(pagination.pages) || 1) : Math.max(1, Math.ceil(rows.length / safePageSize))
  const currentPage = pagination ? Math.min(Number(pagination.page) || 1, pages) : Math.min(page, pages)
  const startIndex = pagination ? ((currentPage - 1) * safePageSize) : ((currentPage - 1) * safePageSize)
  const visibleRows = pagination ? rows : rows.slice(startIndex, startIndex + safePageSize)
  const totalRows = pagination ? Number(pagination.total) || rows.length : rows.length
  const rowsKey = rows.map((row, index) => rowIdentity(row, index)).join('\u001f')

  useEffect(() => {
    if (!pagination) setPage(1)
  }, [rowsKey, pagination])

  useEffect(() => {
    if (!pagination && page > pages) setPage(pages)
  }, [page, pages, pagination])

  return (
    <div className="@container/table">
      <div className="@max-[649px]/table:overflow-visible overflow-x-auto">
        <DesktopTable cols={normalized} rows={visibleRows} emptyLabel={emptyLabel} onRowClick={onRowClick} />
        <div className="@min-[650px]/table:hidden">
          {rows.length === 0 ? (
            <p className="px-5 py-10 text-center text-slate-600 text-sm">{emptyLabel}</p>
          ) : (
            <div>
              {visibleRows.map((row, index) => {
                const absoluteIndex = startIndex + index
                const id = rowIdentity(row, absoluteIndex)
                return (
                  <MobileRow
                    key={id}
                    cols={normalized}
                    row={row}
                    index={absoluteIndex}
                    expanded={openId === id}
                    panelId={`${baseId}-${id}`}
                    onToggle={() => setOpenId((current) => (current === id ? null : id))}
                    onRowClick={onRowClick}
                  />
                )
              })}
            </div>
          )}
        </div>
      </div>
      {pages > 1 && (
        <div className="border-t border-slate-800 px-4 py-3 sm:px-5">
          <TablePagination
            page={currentPage}
            pages={pages}
            onPageChange={pagination?.onPageChange || setPage}
            label={`Showing ${startIndex + 1}–${Math.min(startIndex + visibleRows.length, totalRows)} of ${totalRows}`}
          />
        </div>
      )}
    </div>
  )
}

export function TablePagination({ page, pages, onPageChange, label }) {
  if (!pages || pages <= 1) return null
  return (
    <div className="flex items-center justify-between gap-3 text-sm text-slate-500">
      <span>{label || `Page ${page} of ${pages}`}</span>
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          Previous
        </Button>
        <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onPageChange(page + 1)}>
          Next
        </Button>
      </div>
    </div>
  )
}

export function TableSkeleton({ rows = 6 }) {
  return (
    <div className="@container/table px-4 py-4 space-y-3">
      <div className="hidden @min-[650px]/table:block space-y-3">
        {Array.from({ length: rows }).map((_, i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
      <div className="@min-[650px]/table:hidden space-y-3">
        {Array.from({ length: Math.min(rows, 5) }).map((_, i) => (
          <div key={i} className="space-y-2 py-1">
            <div className="flex justify-between gap-4">
              <Skeleton className="h-4 w-2/5" />
              <Skeleton className="h-4 w-1/4" />
            </div>
            <div className="flex justify-between gap-4">
              <Skeleton className="h-3 w-1/3" />
              <Skeleton className="h-3 w-1/5" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
