import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  RiAlertLine,
  RiCloseLine,
  RiRefreshLine,
  RiSearchLine,
  RiTimeLine,
} from "react-icons/ri";
import { Input, Select } from "../../components/ui/FormField";
import Button from "../../components/ui/Button";
import { platformApi } from "../../lib/api";
import { tenantIdOf } from "../../lib/records";
import {
  EmptyState,
  ErrorBox,
  Metric,
  PageHeader,
} from "./api/apiManagementShared";

const OUTCOMES = [
  ["success", "Success"],
  ["auth_failed", "Auth failed"],
  ["forbidden", "Forbidden"],
  ["not_found", "Not found"],
  ["client_error", "Client error"],
  ["error", "Server error"],
];

function outcomeClass(outcome) {
  if (outcome === "success") return "text-emerald-400 bg-emerald-500/10 border-emerald-500/20";
  if (outcome === "auth_failed" || outcome === "forbidden") return "text-amber-300 bg-amber-500/10 border-amber-500/20";
  return "text-red-300 bg-red-500/10 border-red-500/20";
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-KE", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function Detail({ label, value }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3">
      <p className="text-[10px] uppercase tracking-wider text-slate-600">{label}</p>
      <div className="text-sm text-slate-200 mt-1 break-words">{value || "—"}</div>
    </div>
  );
}

function EventModal({ event, onClose }) {
  if (!event) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-full max-h-[90vh] overflow-y-auto bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl">
        <div className="px-6 py-5 border-b border-slate-800 flex items-center justify-between sticky top-0 bg-slate-900/95">
          <div>
            <p className="text-xs uppercase tracking-widest text-indigo-400">API request</p>
            <h2 className="text-lg font-bold text-white mt-1">
              {event.method} {event.path}
            </h2>
          </div>
          <button type="button" onClick={onClose} className="text-slate-500 hover:text-white text-xl" aria-label="Close">
            <RiCloseLine />
          </button>
        </div>
        <div className="p-6 grid sm:grid-cols-2 gap-3">
          <Detail label="Time" value={formatDate(event.createdAt)} />
          <Detail
            label="Outcome"
            value={
              <span className={`inline-flex px-2 py-0.5 rounded-md border text-xs font-semibold ${outcomeClass(event.outcome)}`}>
                {event.outcome}
              </span>
            }
          />
          <Detail label="Status" value={event.statusCode} />
          <Detail label="Duration" value={`${event.durationMs} ms`} />
          <Detail label="Tenant" value={event.tenantName || event.tenantId} />
          <Detail label="Client" value={event.clientName || event.clientId} />
          <Detail label="Client key" value={event.clientKey} />
          <Detail label="Request ID" value={event.requestId} />
          <Detail label="IP" value={event.ipAddress} />
          <Detail label="Origin" value={event.origin} />
          <Detail label="Error code" value={event.errorCode} />
          <Detail label="Error" value={event.errorMessage} />
          <Detail label="Query" value={event.queryString} />
          <Detail label="Missing scopes" value={(event.missingScopes || []).join(", ")} />
          <div className="sm:col-span-2">
            <Detail label="User agent" value={event.userAgent} />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ApiActivityPage() {
  const [searchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [events, setEvents] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, pages: 1, limit: 25 });
  const [tenants, setTenants] = useState([]);
  const [clients, setClients] = useState([]);
  const [selected, setSelected] = useState(null);
  const [filters, setFilters] = useState({
    search: "",
    outcome: "",
    tenantId: searchParams.get("tenantId") || "",
    clientId: searchParams.get("clientId") || "",
  });
  const [searchInput, setSearchInput] = useState(filters.search);

  useEffect(() => {
    const timer = setTimeout(() => {
      const next = searchInput.trim();
      setFilters((f) => (f.search === next ? f : { ...f, search: next }));
      setMeta((m) => (m.page === 1 ? m : { ...m, page: 1 }));
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = {
        page: meta.page,
        limit: meta.limit,
        search: filters.search.trim() || undefined,
        outcome: filters.outcome || undefined,
        tenantId: filters.tenantId || undefined,
        clientId: filters.clientId || undefined,
      };
      const result = await platformApi.listApiClientActivity(query);
      setEvents(Array.isArray(result?.data) ? result.data : []);
      if (result?.meta) setMeta(result.meta);
    } catch (e) {
      setError(e.message || "Unable to load API activity.");
      setEvents([]);
    } finally {
      setLoading(false);
    }
  }, [filters.search, filters.outcome, filters.tenantId, filters.clientId, meta.page, meta.limit]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    Promise.all([
      platformApi.listTenants({ limit: 100 }),
      platformApi.listApiClients(),
    ]).then(([tenantResult, clientResult]) => {
      setTenants(tenantResult?.data ?? tenantResult ?? []);
      const rows = Array.isArray(clientResult) ? clientResult : (clientResult?.data ?? []);
      setClients(rows);
    }).catch(() => {
      setTenants([]);
      setClients([]);
    });
  }, []);

  const failed = events.filter((e) => e.outcome && e.outcome !== "success").length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="API Activity"
        description="Every request that presented API client credentials is recorded here for diagnosis: status, latency, IP, origin, request ID and failure reason."
        actions={
          <Button variant="secondary" icon={RiRefreshLine} onClick={load} loading={loading}>
            Refresh
          </Button>
        }
      />
      <div className="grid sm:grid-cols-3 gap-4">
        <Metric label="Events" value={(meta.total ?? 0).toLocaleString()} />
        <Metric label="Failures on this page" value={failed} icon={RiAlertLine} />
        <Metric
          label="Latest"
          value={events[0] ? formatDate(events[0].createdAt) : "—"}
          icon={RiTimeLine}
        />
      </div>
      <ErrorBox error={error} retry={load} />
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 grid md:grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="relative">
          <RiSearchLine className="absolute left-3 top-3 text-slate-500" />
          <Input
            className="pl-9"
            placeholder="Path, client, tenant, request ID"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </div>
        <Select
          value={filters.outcome}
          onChange={(e) => {
            setMeta((m) => ({ ...m, page: 1 }));
            setFilters((f) => ({ ...f, outcome: e.target.value }));
          }}
        >
          <option value="">All outcomes</option>
          {OUTCOMES.map(([id, label]) => (
            <option key={id} value={id}>{label}</option>
          ))}
        </Select>
        <Select
          value={filters.tenantId}
          onChange={(e) => {
            setMeta((m) => ({ ...m, page: 1 }));
            setFilters((f) => ({ ...f, tenantId: e.target.value }));
          }}
        >
          <option value="">All tenants</option>
          {tenants.map((t) => {
            const id = tenantIdOf(t);
            return <option key={id} value={id}>{t.name}</option>;
          })}
        </Select>
        <Select
          value={filters.clientId}
          onChange={(e) => {
            setMeta((m) => ({ ...m, page: 1 }));
            setFilters((f) => ({ ...f, clientId: e.target.value }));
          }}
        >
          <option value="">All clients</option>
          {clients.map((c) => (
            <option key={c.clientId} value={c.clientId}>
              {c.name} ({c.tenantName || "Tenant"})
            </option>
          ))}
        </Select>
      </div>
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800">
          <h2 className="font-semibold text-white">Request log</h2>
          <p className="text-xs text-slate-500 mt-1">
            Secrets are never stored. Click a row for IP, origin, user agent and error detail.
          </p>
        </div>
        {loading ? (
          <div className="p-8 text-sm text-slate-500">Loading activity…</div>
        ) : events.length === 0 ? (
          <EmptyState
            title="No API requests recorded yet"
            description="Requests appear after a tenant frontend or integration calls /api/v1/integrations with X-Client-Key and X-Client-Secret (or HTTP Basic)."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-left text-xs uppercase tracking-widest text-slate-600">
                  <th className="px-5 py-3">Time</th>
                  <th className="px-5 py-3">Request</th>
                  <th className="px-5 py-3">Client / Tenant</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Latency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {events.map((event) => (
                  <tr
                    key={event.logId}
                    className="hover:bg-slate-800/40 cursor-pointer"
                    onClick={() => setSelected(event)}
                  >
                    <td className="px-5 py-3.5 text-slate-400 whitespace-nowrap">{formatDate(event.createdAt)}</td>
                    <td className="px-5 py-3.5">
                      <p className="text-slate-200 font-medium">
                        {event.method} {event.path}
                      </p>
                      {event.errorMessage && (
                        <p className="text-xs text-red-300 mt-1 truncate max-w-md">{event.errorMessage}</p>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="text-slate-200">{event.clientName || event.clientKey || "Unknown client"}</p>
                      <p className="text-xs text-slate-500 mt-1">{event.tenantName || "—"}</p>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={`inline-flex px-2 py-0.5 rounded-md border text-xs font-semibold ${outcomeClass(event.outcome)}`}>
                        {event.statusCode} · {event.outcome}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-slate-400">{event.durationMs} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {meta.pages > 1 && (
        <div className="flex items-center justify-between text-sm text-slate-500">
          <span>Page {meta.page} of {meta.pages}</span>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={meta.page <= 1}
              onClick={() => setMeta((m) => ({ ...m, page: m.page - 1 }))}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={meta.page >= meta.pages}
              onClick={() => setMeta((m) => ({ ...m, page: m.page + 1 }))}
            >
              Next
            </Button>
          </div>
        </div>
      )}
      <EventModal event={selected} onClose={() => setSelected(null)} />
      <p className="text-xs text-slate-600">
        Diagnose a client from its record:{" "}
        <Link to="/platform/api-clients" className="text-indigo-400 hover:text-indigo-300">
          API clients
        </Link>
      </p>
    </div>
  );
}
