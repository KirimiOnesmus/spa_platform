export default function PageHeader({
  title,
  lede,
  description,
  actions,
  leading,
  eyebrow,
  eyebrowClassName = 'text-xs font-semibold uppercase tracking-widest text-indigo-400',
  size = 'page',
}) {
  const subtitle = lede ?? description
  const titleClass = size === 'dash'
    ? `dash-greeting ${eyebrow ? 'mt-1' : ''}`
    : `page-title ${eyebrow ? 'mt-1' : ''}`

  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 flex items-start gap-3">
        {leading || null}
        <div className="min-w-0">
          {eyebrow ? <p className={eyebrowClassName}>{eyebrow}</p> : null}
          <h1 className={titleClass}>{title}</h1>
          {subtitle ? <p className="page-lede">{subtitle}</p> : null}
        </div>
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
      ) : null}
    </div>
  )
}
