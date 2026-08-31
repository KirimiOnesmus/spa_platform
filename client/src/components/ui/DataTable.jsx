import { RiSearchLine } from 'react-icons/ri'

export function TableShell({ title, action, search, onSearch, children }) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
      {(title || action || search !== undefined) && (
        <div className="px-5 py-4 border-b border-slate-800 flex items-center gap-3 flex-wrap">
          {title && <h3 className="font-semibold text-white flex-1">{title}</h3>}
          {search !== undefined && (
            <div className="relative">
              <RiSearchLine className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm" />
              <input
                type="search"
                placeholder="Search…"
                value={search}
                onChange={e => onSearch?.(e.target.value)}
                className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-950/40 border border-slate-700 text-sm text-slate-200 placeholder:text-slate-600 focus:border-indigo-500 focus:outline-none w-44"
              />
            </div>
          )}
          {action}
        </div>
      )}
      <div className="overflow-x-auto">
        {children}
      </div>
    </div>
  )
}

export function Table({ cols, rows, emptyLabel = 'No records found.', onRowClick }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-slate-800">
          {cols.map(c => (
            <th
              key={c.key}
              className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-widest text-slate-500"
            >
              {c.label}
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
            key={row.id ?? i}
            className={`hover:bg-slate-800/40 transition-colors ${onRowClick ? 'cursor-pointer' : ''}`}
            onClick={onRowClick ? (e) => {
              if (e.target.closest('button, a, input, select, textarea, label')) return
              onRowClick(row)
            } : undefined}
          >
            {cols.map(c => (
              <td key={c.key} className="px-5 py-3.5 text-slate-300">
                {c.render ? c.render(row) : row[c.key]}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
