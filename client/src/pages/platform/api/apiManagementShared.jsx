import { Link } from 'react-router-dom'
import {
  RiArrowLeftLine, RiCheckLine, RiCloseLine, 
  // RiCopyLine,
  RiDeleteBinLine, RiKey2Line, RiLinkM, RiRefreshLine,
  RiSearchLine, RiShieldCheckLine, RiTimeLine
} from 'react-icons/ri'
import Button from '../../../components/ui/Button'
import { Input, Select, Textarea, FormField } from '../../../components/ui/FormField'
import StatusBadge from '../../../components/ui/StatusBadge'

export const scopes = [
  ['public:config', 'Public configuration', 'Read public tenant configuration.'],
  ['services:read', 'Services', 'Read services and service availability.'],
  ['branches:read', 'Branches', 'Read tenant branches and locations.'],
  ['booking:create', 'Create bookings', 'Create customer bookings.'],
  ['booking:read', 'Read bookings', 'Read booking status and details.'],
  ['products:read', 'Products', 'Read products and catalogue data.'],
  ['customers:read', 'Customers', 'Read customer records.'],
]

export function PageHeader({ eyebrow = 'Platform / API Management', title, description, actions }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        {eyebrow ? <p className="text-xs font-semibold uppercase tracking-widest text-indigo-400">{eyebrow}</p> : null}
        <h1 className={`page-title ${eyebrow ? 'mt-1' : ''}`}>{title}</h1>
        {description ? <p className="page-lede max-w-2xl">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div> : null}
    </div>
  )
}

export function Metric({ label, value, icon: Icon }) {
  return <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
    <div className="flex items-center justify-between">
      <span className="text-xs uppercase tracking-widest text-slate-500">{label}</span>
      {Icon && <Icon className="text-indigo-400" />}
    </div>
    <div className="stat-value mt-3">{value}</div>
  </div>
}

export function BackLink({ to='/platform/api-clients', children='API Clients' }) {
  return <Link to={to} className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-200">
    <RiArrowLeftLine /> {children}
  </Link>
}

export function CopyButton({ value, label='Copy' }) {
  async function copy() {
    try { await navigator.clipboard.writeText(value) } catch {}
  }
  return <Button type="button" size="sm" variant="ghost"
  //  icon={RiCopyLine} 
   onClick={copy}>{label}</Button>
}

export function EmptyState({ icon: Icon = RiKey2Line, title, description, action }) {
  return <div className="py-14 text-center">
    <div className="w-12 h-12 rounded-2xl bg-slate-800 mx-auto flex items-center justify-center">
      <Icon className="text-slate-500 text-xl" />
    </div>
    <h3 className="text-white font-semibold mt-4">{title}</h3>
    {description && <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">{description}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
}

export function ErrorBox({ error, retry }) {
  if (!error) return null
  return <div className="rounded-xl border border-red-500/20 bg-red-500/10 text-red-300 px-4 py-3 text-sm flex items-center justify-between gap-4">
    <span>{error}</span>
    {retry && <button type="button" onClick={retry} className="font-semibold hover:text-white">Retry</button>}
  </div>
}

export function ClientSecretNotice({ clientId, clientKey, secret }) {
  return <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-5 space-y-4">
    <div className="flex gap-3">
      <RiShieldCheckLine className="text-amber-400 text-xl shrink-0" />
      <div>
        <h3 className="font-semibold text-white">Save these credentials now</h3>
        <p className="text-xs text-slate-500 mt-1">The client secret is shown once. Store it in your secret manager. Requests authenticate with the client key and secret, not the internal client ID.</p>
      </div>
    </div>
    {clientId && (
      <div>
        <p className="text-[10px] uppercase tracking-widest text-slate-600">Internal client ID</p>
        <div className="mt-1 flex items-center justify-between gap-2 rounded-xl bg-slate-950 border border-slate-800 px-3 py-2">
          <code className="text-sm text-slate-400 break-all">{clientId}</code>
          <CopyButton value={clientId} />
        </div>
      </div>
    )}
    <div>
      <p className="text-[10px] uppercase tracking-widest text-slate-600">Client key</p>
      <div className="mt-1 flex items-center justify-between gap-2 rounded-xl bg-slate-950 border border-slate-800 px-3 py-2">
        <code className="text-sm text-slate-200 break-all">{clientKey}</code>
        <CopyButton value={clientKey} label="Copy key" />
      </div>
    </div>
    <div>
      <p className="text-[10px] uppercase tracking-widest text-slate-600">Client secret</p>
      <div className="mt-1 flex items-center justify-between gap-2 rounded-xl bg-slate-950 border border-slate-800 px-3 py-2">
        <code className="text-sm text-amber-300 break-all">{secret}</code>
        <CopyButton value={secret} label="Copy secret" />
      </div>
    </div>
    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400 space-y-1">
      <p className="text-slate-300 font-medium">Use on every API request</p>
      <p><code className="text-indigo-300">X-Client-Key</code>: the client key</p>
      <p><code className="text-indigo-300">X-Client-Secret</code>: the client secret</p>
      <p>Or HTTP Basic with key as username and secret as password, against <code className="text-slate-300">/api/v1/integrations/…</code></p>
    </div>
  </div>
}

export { RiCloseLine, RiDeleteBinLine, RiLinkM, RiRefreshLine, RiSearchLine, RiTimeLine, RiCheckLine, RiKey2Line, FormField, Input, Select, Textarea, StatusBadge }
