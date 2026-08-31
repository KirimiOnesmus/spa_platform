import { useEffect, useState } from "react";
import { RiLockLine } from "react-icons/ri";
import { platformApi } from "../../lib/api";
import { ErrorBox, PageHeader } from "./api/apiManagementShared";

export default function ApiScopesPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [catalog, setCatalog] = useState([]);

  useEffect(() => {
    (async () => {
      setError(null);
      try {
        const result = await platformApi.listApiScopes();
        const rows = Array.isArray(result) ? result : (result?.data ?? []);
        setCatalog(rows);
      } catch (e) {
        setError(e.message || "Unable to load API scopes.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="API Scopes"
        description="Platform-defined permissions that can be assigned to API clients. Scope definitions are code-backed and cannot be edited from this screen."
      />
      <ErrorBox error={error} />
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800">
          <h2 className="font-semibold text-white">Available scopes</h2>
          <p className="text-xs text-slate-500 mt-1">
            Keep permissions narrow. Administrative access should never be
            granted to public frontend clients.
          </p>
        </div>
        {loading ? (
          <div className="p-8 text-sm text-slate-500">Loading scopes…</div>
        ) : (
          <div className="divide-y divide-slate-800">
            {catalog.map((item) => {
              const id = item.scope ?? item.id;
              return (
                <div key={id} className="px-5 py-4">
                  <code className="text-sm text-indigo-300">{id}</code>
                  <p className="text-sm text-slate-200 mt-1">{item.label}</p>
                  <p className="text-xs text-slate-500 mt-1">{item.description}</p>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <div className="rounded-xl border border-slate-800 bg-slate-900 px-4 py-3 text-xs text-slate-500 flex gap-2">
        <RiLockLine className="text-indigo-400 shrink-0" /> Assign scopes on each
        API client. This catalog is the source of allowed values.
      </div>
    </div>
  );
}
