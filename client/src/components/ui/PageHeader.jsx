export default function PageHeader({
  title,
  lede,
  description,
  actions,
  leading,
  eyebrow,
  eyebrowClassName = 'workspace-page-eyebrow',
  size = 'page',
}) {
  const subtitle = lede ?? description
  const titleClass = size === 'dash'
    ? `dash-greeting ${eyebrow ? 'mt-1' : ''}`
    : `workspace-page-title ${eyebrow ? 'mt-1' : ''}`

  return (
    <header className={`workspace-page-header${size === 'dash' ? ' is-dashboard-header' : ''}`}>
      <div className="min-w-0 flex items-start gap-3">
        {leading || null}
        <div className="min-w-0">
          {eyebrow ? <p className={eyebrowClassName}>{eyebrow}</p> : null}
          <h1 className={titleClass}>{title}</h1>
          {subtitle ? <p className="workspace-page-lede">{subtitle}</p> : null}
        </div>
      </div>
      {actions ? (
        <div className="workspace-page-actions">{actions}</div>
      ) : null}
    </header>
  )
}
