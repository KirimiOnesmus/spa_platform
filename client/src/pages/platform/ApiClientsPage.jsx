import { useEffect, useState,useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  RiAddLine,
  RiAppsLine,
  RiCheckLine,
  RiKey2Line,
  RiRefreshLine,
  RiSearchLine,
  RiShieldCheckLine,
} from "react-icons/ri";
import Button from "../../components/ui/Button";
import { Input, Select } from "../../components/ui/FormField";
import StatusBadge from "../../components/ui/StatusBadge";
import { platformApi } from "../../lib/api";
import { tenantIdOf } from "../../lib/records";
import { useServerList } from "../../lib/useServerList";
import { TablePagination } from "../../components/ui/DataTable";
import {
  ErrorBox,
  EmptyState,
  Metric,
  PageHeader,
} from "./api/apiManagementShared";

export default function ApiClientsPage() {
  const navigate = useNavigate();
  const [tenants, setTenants] = useState([]);
  const [filters, setFilters] = useState({
    search: "",
    tenantId: "",
    status: "",
  });
  const fetchPage = useCallback((params) => platformApi.listApiClients(params), []);
  const { rows: clients, loading, error, reload: load, pagination, meta } = useServerList(fetchPage, {
    tenantId: filters.tenantId || undefined,
    status: filters.status || undefined,
    search: filters.search.trim(),
  });

  useEffect(() => {
    platformApi.listTenants({ limit: 100 }).then((result) => setTenants(result?.data ?? result ?? [])).catch(() => setTenants([]));
  }, []);

  const stats = { total: meta.total, active: Number(meta.summary?.active || 0), revoked: Number(meta.summary?.revoked || 0) };



  return (
    <div className="space-y-6">
      <PageHeader
        title="API Clients"
        description="Manage credentials that allow tenant frontends and applications to access the platform API."
        actions={
          <>
            <Button variant="secondary" icon={RiRefreshLine} onClick={load}>
              Refresh
            </Button>
            <Button
              icon={RiAddLine}
              onClick={() => navigate("/platform/api-clients/new")}
            >
              Create API client
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Metric label="Clients" value={stats.total} icon={RiAppsLine} />
        <Metric label="Active" value={stats.active} icon={RiCheckLine} />
        <Metric
          label="Revoked"
          value={stats.revoked}
          icon={RiShieldCheckLine}
        />
      </div>

      <ErrorBox error={error?.message || error} retry={load} />

      <section className="space-y-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 grid md:grid-cols-3 gap-3">
          <div className="relative">
            <RiSearchLine className="absolute left-3 top-3 text-slate-500" />
            <Input
              className="pl-9"
              placeholder="Search client or tenant"
              value={filters.search}
              onChange={(e) =>
                setFilters((f) => ({ ...f, search: e.target.value }))
              }
            />
          </div>
          <Select
            value={filters.tenantId}
            onChange={(e) =>
              setFilters((f) => ({ ...f, tenantId: e.target.value }))
            }
          >
            <option value="">All tenants</option>
            {tenants.map((t) => {
              const id = tenantIdOf(t);
              return (
                <option key={id} value={id}>
                  {t.name}
                </option>
              );
            })}
          </Select>
          <Select
            value={filters.status}
            onChange={(e) =>
              setFilters((f) => ({ ...f, status: e.target.value }))
            }
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="revoked">Revoked</option>
          </Select>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800">
            <h2 className="font-semibold text-white">Registered clients</h2>
            <p className="text-xs text-slate-500 mt-1">
              Secrets are never displayed after creation.
            </p>
          </div>
          {loading ? (
            <div className="p-8 text-sm text-slate-500">
              Loading API clients…
            </div>
          ) : clients.length === 0 ? (
            <EmptyState
              icon={RiKey2Line}
              title="No API clients"
              description="Create a client when a tenant needs authenticated API access."
              action={
                <Button
                  icon={RiAddLine}
                  onClick={() => navigate("/platform/api-clients/new")}
                >
                  Create API client
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-slate-800">
              {clients.map((client) => (
                <div
                  key={client.clientId}
                  className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-800/30"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
                      <RiKey2Line className="text-indigo-400" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-semibold text-white">
                          {client.name}
                        </h3>
                        <StatusBadge
                          status={
                            client.isActive === false ? "inactive" : "active"
                          }
                        />
                      </div>
                      <div className="text-sm text-slate-400 mt-1">
                        {client.tenantName || client.tenant?.name || "Tenant"} ·{" "}
                        <span className="capitalize">{client.environment || "production"}</span>
                        {" · "}
                        <code className="text-slate-500">
                          {client.clientKey || client.clientId}
                        </code>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">
                        {client.lastUsedAt
                          ? `Last used ${new Date(client.lastUsedAt).toLocaleString()}`
                          : "Not used yet"}
                      </p>
                    </div>
                  </div>
                  <Link
                    to={`/platform/api-clients/${client.clientId}`}
                    className="text-sm font-semibold text-indigo-400 hover:text-indigo-300"
                  >
                    Manage
                  </Link>
                </div>
              ))}
            </div>
          )}
          {pagination.pages > 1 && <div className="border-t border-slate-800 px-5 py-3"><TablePagination page={pagination.page} pages={pagination.pages} onPageChange={pagination.onPageChange} label={`${((pagination.page - 1) * 9) + 1}–${Math.min(pagination.page * 9, pagination.total)} of ${pagination.total}`} /></div>}
        </div>
      </section>
    </div>
  );
}
