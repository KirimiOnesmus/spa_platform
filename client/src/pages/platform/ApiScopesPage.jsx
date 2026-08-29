import { useEffect, useState } from "react";
import Skeleton from "../../components/ui/Skeleton";
import { RiCheckLine, RiLockLine, RiSaveLine } from "react-icons/ri";
import Button from "../../components/ui/Button";
import { scopes, PageHeader } from "./api/apiManagementShared";
export default function ApiScopesPage() {
  const [loading, setLoading] = useState(true);

    const [selected, setSelected] = useState(
    () => new Set(scopes.map((s) => s[0])),
  );
  
  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 400);
    return () => clearTimeout(t);
  }, []);
  if (loading)
    return (
      <div className="p-6 space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );

  function toggle(id) {
    setSelected((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  }
  return (
    <div className="space-y-6">
      <PageHeader
        title="API Scopes"
        description="Define the permissions available to API clients. Client assignments are managed from each client."
        actions={<Button icon={RiSaveLine}>Save scope configuration</Button>}
      />
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800">
          <h2 className="font-semibold text-white">Available scopes</h2>
          <p className="text-xs text-slate-500 mt-1">
            Keep permissions narrow. Administrative access should never be
            granted to public frontend clients.
          </p>
        </div>
        <div className="divide-y divide-slate-800">
          {scopes.map(([id, name, desc]) => (
            <label
              key={id}
              className="px-5 py-4 flex items-start gap-3 cursor-pointer hover:bg-slate-800/30"
            >
              <input
                type="checkbox"
                checked={selected.has(id)}
                onChange={() => toggle(id)}
                className="mt-1"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <code className="text-sm text-indigo-300">{id}</code>
                  {selected.has(id) && (
                    <RiCheckLine className="text-emerald-400" />
                  )}
                </div>
                <p className="text-sm text-slate-200 mt-1">{name}</p>
                <p className="text-xs text-slate-500 mt-1">{desc}</p>
              </div>
            </label>
          ))}
        </div>
      </div>
      <div className="rounded-xl border border-slate-800 bg-slate-900 px-4 py-3 text-xs text-slate-500 flex gap-2">
        <RiLockLine className="text-indigo-400 shrink-0" /> Scope definitions
        are platform-level policy. Existing clients should only receive the
        permissions they actually need.
      </div>
    </div>
  );
}
