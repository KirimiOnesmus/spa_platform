import ThemeToggle from './ThemeToggle'

export default function AuthScreen({ title, lede, icon: Icon, mark, children, footer }) {
  return (
    <div className="relative min-h-screen bg-slate-950 flex items-center justify-center px-4 py-8">
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-8 text-center">
          {mark}
          {Icon ? (
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600">
              <Icon className="text-2xl text-[#fff]" aria-hidden="true" />
            </div>
          ) : null}
          <h1 className="page-title">{title}</h1>
          {lede ? <p className="page-lede text-center">{lede}</p> : null}
        </div>
        <div className="dashboard-card p-6">{children}</div>
        {footer}
      </div>
    </div>
  )
}
