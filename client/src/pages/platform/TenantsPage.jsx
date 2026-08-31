import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  RiAddLine,
  RiBuildingLine,
  RiEyeLine,
  RiEditLine,
  RiPauseCircleLine,
  RiCheckboxCircleLine,
  RiCloseCircleLine,
  RiRefreshLine,
} from "react-icons/ri";
import { TableShell, Table } from "../../components/ui/DataTable";
import Button from "../../components/ui/Button";
import StatusBadge from "../../components/ui/StatusBadge";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../components/ui/States";
import { platformApi } from "../../lib/api";

function fmtDate(value) {
  if (!value) return "—";

  const d = new Date(value);

  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleDateString("en-KE", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
}

export default function TenantsPage() {
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();

  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({
    total: 0,
    page: 1,
    pages: 1,
    limit: 20,
  });
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setMeta((m) => (m.page === 1 ? m : { ...m, page: 1 }));
  }, [debouncedSearch, status]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const result = await platformApi.listTenants({
        page: meta.page,
        limit: meta.limit,
        status: status || undefined,
        search: debouncedSearch || undefined,
      });

      const data = Array.isArray(result)
        ? result
        : result?.data ?? [];

      setRows(data);

      if (result?.meta) {
        setMeta(result.meta);
      }
    } catch (err) {
      setError(err.message ?? "Failed to load tenants");
    } finally {
      setLoading(false);
    }
  }, [meta.page, meta.limit, status, debouncedSearch]);

  useEffect(() => {
    load();
  }, [load]);

  async function changeStatus(row, nextStatus) {
    if (nextStatus === "closed") {
      const confirmed = window.confirm(
        `Close ${row.name}? Owners and staff will be blocked from signing in until the tenant is activated again.`,
      );
      if (!confirmed) return;
    }

    const reason = window.prompt(
      `Reason for changing ${row.name} to ${nextStatus}:`,
      "",
    );

    if (reason === null) return;

    setBusyId(row.tenant_id);
    setError(null);

    try {
      await platformApi.updateTenantStatus(row.tenant_id, {
        status: nextStatus,
        reason: reason || undefined,
      });

      await load();
    } catch (err) {
      setError(err.message ?? "Failed to update tenant status");
    } finally {
      setBusyId(null);
    }
  }

  const cols = [
    {
      key: "name",
      label: "Tenant",
      render: (r) => (
        <button
          type="button"
          onClick={() =>
            navigate(`/platform/tenants/${r.tenant_id}`)
          }
          className="flex items-center gap-3 text-left group"
        >
          <div className="w-8 h-8 bg-indigo-500/10 border border-indigo-500/20 rounded-lg flex items-center justify-center shrink-0">
            <RiBuildingLine className="text-indigo-400 text-sm" />
          </div>

          <div>
            <p className="font-medium text-slate-200 group-hover:text-indigo-300">
              {r.name}
            </p>

            <p className="text-xs text-slate-500">
              /{r.slug}
            </p>
          </div>
        </button>
      ),
    },

    {
      key: "owner_name",
      label: "Owner",
      render: (r) => (
        <div>
          <p className="text-slate-300">
            {r.owner_name ?? "Not assigned"}
          </p>

          <p className="text-xs text-slate-600">
            {r.owner_email ?? ""}
          </p>
        </div>
      ),
    },

    {
      key: "subscription_plan",
      label: "Plan",
      render: (r) => (
        <span className="text-xs px-2 py-0.5 bg-slate-800 border border-slate-700 rounded-md text-slate-400 capitalize">
          {r.subscription_plan ?? "—"}
        </span>
      ),
    },

    {
      key: "branch_count",
      label: "Branches",
    },

    {
      key: "user_count",
      label: "Users",
    },

    {
      key: "created_at",
      label: "Created",
      render: (r) => fmtDate(r.created_at),
    },

    {
      key: "status",
      label: "Status",
      render: (r) => <StatusBadge status={r.status} />,
    },

    {
      key: "actions",
      label: "",
      render: (r) => (
        <div className="flex items-center gap-1">

          <button
            type="button"
            aria-label="View tenant"
            onClick={() =>
              navigate(`/platform/tenants/${r.tenant_id}`)
            }
            className="p-1.5 rounded-lg text-slate-600 hover:text-indigo-400 hover:bg-indigo-500/10"
          >
            <RiEyeLine />
          </button>

  
          <button
            type="button"
            aria-label="Edit tenant"
            onClick={() =>
              navigate(`/platform/tenants/${r.tenant_id}/edit`)
            }
            className="p-1.5 rounded-lg text-slate-600 hover:text-indigo-400 hover:bg-indigo-500/10"
          >
            <RiEditLine />
          </button>

          {r.status === "active" || r.status === "trial" ? (
            <button
              type="button"
              disabled={busyId === r.tenant_id}
              aria-label="Suspend tenant"
              onClick={() => changeStatus(r, "suspended")}
              className="p-1.5 rounded-lg text-slate-600 hover:text-amber-400 hover:bg-amber-500/10 disabled:opacity-40"
            >
              <RiPauseCircleLine />
            </button>
          ) : r.status === "suspended" || r.status === "closed" ? (
            <button
              type="button"
              disabled={busyId === r.tenant_id}
              aria-label="Activate tenant"
              onClick={() => changeStatus(r, "active")}
              className="p-1.5 rounded-lg text-slate-600 hover:text-emerald-400 hover:bg-emerald-500/10 disabled:opacity-40"
            >
              <RiCheckboxCircleLine />
            </button>
          ) : null}
          {r.status !== "closed" ? (
            <button
              type="button"
              disabled={busyId === r.tenant_id}
              aria-label="Close tenant"
              onClick={() => changeStatus(r, "closed")}
              className="p-1.5 rounded-lg text-slate-600 hover:text-red-400 hover:bg-red-500/10 disabled:opacity-40"
            >
              <RiCloseCircleLine />
            </button>
          ) : null}
        </div>
      ),
    },
  ];


  if (loading && rows.length === 0) {
    return <LoadingState label="Loading tenants…" />;
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">
            Tenants
          </h1>

          <p className="text-sm text-slate-500 mt-0.5">
            {meta.total} registered tenants
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            icon={RiRefreshLine}
            onClick={load}
            loading={loading}
          >
            Refresh
          </Button>

          <Button
            icon={RiAddLine}
            onClick={() => navigate("/platform/tenants/new")}
          >
            Add Tenant
          </Button>
        </div>
      </div>

      {/* Error */}
      {error && <ErrorState message={error} />}

      {/* Table */}
      <TableShell
        search={search}
        onSearch={setSearch}
        action={
          <select
            value={status}
            onChange={(e) => {
              setMeta((m) => ({
                ...m,
                page: 1,
              }));

              setStatus(e.target.value);
            }}
            className="ml-auto px-3 py-1.5 rounded-lg bg-slate-950/40 border border-slate-700 text-sm text-slate-300 focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All statuses</option>
            <option value="trial">Trial</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="closed">Closed</option>
          </select>
        }
      >
        {rows.length === 0 ? (
          <EmptyState
            icon={RiBuildingLine}
            title="No tenants found."
            body={
              search
                ? "Try a different search."
                : "Create your first tenant to get started."
            }
          />
        ) : (
          <Table
            cols={cols}
            rows={rows}
          />
        )}
      </TableShell>

      {/* Pagination */}
      {meta.pages > 1 && (
        <div className="flex items-center justify-between text-sm text-slate-500">
          <span>
            Page {meta.page} of {meta.pages}
          </span>

          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={meta.page <= 1}
              onClick={() =>
                setMeta((m) => ({
                  ...m,
                  page: m.page - 1,
                }))
              }
            >
              Previous
            </Button>

            <Button
              variant="secondary"
              size="sm"
              disabled={meta.page >= meta.pages}
              onClick={() =>
                setMeta((m) => ({
                  ...m,
                  page: m.page + 1,
                }))
              }
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}