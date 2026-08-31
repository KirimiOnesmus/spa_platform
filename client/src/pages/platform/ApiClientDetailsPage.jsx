import { useEffect, useState, useCallback } from "react";
import Skeleton from "../../components/ui/Skeleton";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  RiDeleteBinLine,
  RiEditLine,
  RiKey2Line,
  RiRefreshLine,
  RiShieldCheckLine,
} from "react-icons/ri";
import Button from "../../components/ui/Button";
import StatusBadge from "../../components/ui/StatusBadge";
import { platformApi } from "../../lib/api";
import {
  BackLink,
  ErrorBox,
  PageHeader,
} from "./api/apiManagementShared";

export default function ApiClientDetailsPage() {
  const [loading, setLoading] = useState(true);
    const { clientId } = useParams();
  const navigate = useNavigate();
  const [client, setClient] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await platformApi.getApiClient(clientId);
      setClient(r.data ?? r);
    } catch (e) {
      setError(e.message || "Unable to load API client.");
    } finally {
      setLoading(false);
    }
  }, [clientId]);

    useEffect(() => {
    load();
  }, [load]);
  if (loading)
    return (
      <div className="p-6 space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );


  async function revoke() {
    if (
      !window.confirm(
        "Revoke this API client? Existing credentials will stop working.",
      )
    )
      return;
    setBusy(true);
    try {
      await platformApi.revokeApiClient(clientId);
      await load();
    } catch (e) {
      setError(e.message || "Unable to revoke client.");
    } finally {
      setBusy(false);
    }
  }
  if (loading)
    return <div className="text-sm text-slate-500">Loading API client…</div>;
  if (!client)
    return (
      <div className="space-y-4">
        <BackLink />
        <ErrorBox error={error || "API client not found."} retry={load} />
      </div>
    );
  const active = client.isActive !== false;
  return (
    <div className="space-y-6">
      <BackLink />
      <PageHeader
        title={client.name}
        description={`${client.tenantName || "Tenant"} · API client`}
        actions={
          <>
            <Button variant="secondary" icon={RiRefreshLine} onClick={load}>
              Refresh
            </Button>
            <Button
              variant="ghost"
              icon={RiEditLine}
              onClick={() => navigate(`/platform/api-clients/${clientId}/edit`)}
            >
              Edit
            </Button>
            {active && (
              <Button
                variant="danger"
                icon={RiDeleteBinLine}
                loading={busy}
                onClick={revoke}
              >
                Revoke
              </Button>
            )}
          </>
        }
      />
      <ErrorBox error={error} />
      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex gap-3">
              <div className="w-11 h-11 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
                <RiKey2Line className="text-indigo-400 text-xl" />
              </div>
              <div>
                <h2 className="font-semibold text-white">Client access</h2>
                <p className="text-xs text-slate-500 mt-1">
                  Credentials are managed by the platform.
                </p>
              </div>
            </div>
            <StatusBadge status={active ? "active" : "inactive"} />
          </div>
          <div className="grid md:grid-cols-2 gap-5 text-sm">
            <div>
              <p className="text-xs text-slate-600">Client ID</p>
              <code className="text-slate-200 mt-1 block break-all">
                {client.clientId}
              </code>
            </div>
            <div>
              <p className="text-xs text-slate-600">Client key</p>
              <code className="text-slate-200 mt-1 block break-all">
                {client.clientKey || "—"}
              </code>
            </div>
            <div>
              <p className="text-xs text-slate-600">Environment</p>
              <p className="text-slate-200 mt-1 capitalize">
                {client.environment || "production"}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-600">Last used</p>
              <p className="text-slate-200 mt-1">
                {client.lastUsedAt
                  ? new Date(client.lastUsedAt).toLocaleString()
                  : "Never"}
              </p>
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-4 text-xs text-slate-400 space-y-1">
            <p className="text-slate-200 font-medium">Authenticate requests with</p>
            <p><code className="text-indigo-300">X-Client-Key</code>: {client.clientKey || "—"}</p>
            <p><code className="text-indigo-300">X-Client-Secret</code>: stored only at creation — never shown again</p>
            <p>Call <code className="text-slate-300">/api/v1/integrations/session</code> to verify the client.</p>
          </div>
          <div>
            <h3 className="font-semibold text-white">Allowed origins</h3>
            <div className="mt-3 space-y-2">
              {(client.allowedOrigins || []).length ? (
                client.allowedOrigins.map((origin) => (
                  <div
                    key={origin}
                    className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-slate-300"
                  >
                    {origin}
                  </div>
                ))
              ) : (
                <p className="text-sm text-slate-500">No origins configured.</p>
              )}
            </div>
          </div>
          <div>
            <h3 className="font-semibold text-white">Scopes</h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {(client.scopes || []).length ? (
                client.scopes.map((scope) => (
                  <code
                    key={scope}
                    className="rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1 text-xs text-indigo-300"
                  >
                    {scope}
                  </code>
                ))
              ) : (
                <p className="text-sm text-slate-500">No scopes assigned.</p>
              )}
            </div>
          </div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <h3 className="font-semibold text-white">Security</h3>
          <div className="mt-4 space-y-4 text-sm">
            <div className="flex gap-3">
              <RiShieldCheckLine className="text-emerald-400 shrink-0" />
              <div>
                <p className="text-slate-200">Secret protected</p>
                <p className="text-xs text-slate-500 mt-1">
                  The existing secret is never returned to the browser.
                </p>
              </div>
            </div>
            <div>
              <p className="text-xs text-slate-600">Created</p>
              <p className="text-slate-200 mt-1">
                {client.createdAt
                  ? new Date(client.createdAt).toLocaleString()
                  : "—"}
              </p>
            </div>
            <Link
              to={`/platform/api-clients/activity?clientId=${clientId}`}
              className="text-indigo-400 hover:text-indigo-300 text-sm font-semibold block"
            >
              View request log
            </Link>
            <Link
              to="/platform/api-clients/scopes"
              className="text-indigo-400 hover:text-indigo-300 text-sm font-semibold"
            >
              View API scopes
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
