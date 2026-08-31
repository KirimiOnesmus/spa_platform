import { useEffect, useState, useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import Skeleton from "../../components/ui/Skeleton";

import {
  RiAlertLine,
  RiArrowDownSLine,
  RiCloseLine,
  RiFileList3Line,
  RiFilter3Line,
  RiRefreshLine,
  RiSearchLine,
  RiShieldCheckLine,
  RiTimeLine,
} from "react-icons/ri";

import { platformApi } from "../../lib/api";
import Button from "../../components/ui/Button";
import StatusBadge from "../../components/ui/StatusBadge";

import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../components/ui/States";

import { FormField, Input } from "../../components/ui/FormField";

const ROLE_LABELS = {
  system_admin: "System Admin",
  owner: "Owner",
  manager: "Manager",
  dispatch_officer: "Dispatch Officer",
  staff: "Staff",
};

const ACTION_LABELS = {
  "auth.login": "Logged in",
  "auth.logout": "Logged out",
  "auth.login_failed": "Failed login",
  "auth.token_refreshed": "Refreshed session",
  "auth.mfa_enabled": "Enabled MFA",
  "auth.mfa_disabled": "Disabled MFA",
  "auth.password_changed": "Changed password",
  "auth.password_reset": "Reset password",

  "tenant.created": "Created tenant",
  "tenant.updated": "Updated tenant",
  "tenant.suspended": "Suspended tenant",
  "tenant.activated": "Activated tenant",
  "tenant.closed": "Closed tenant",
  "tenant.provisioned": "Provisioned tenant",

  "user.created": "Created user",
  "user.updated": "Updated user",
  "user.deactivated": "Deactivated user",
  "user.role_changed": "Changed user role",
  "user.branch_assigned": "Assigned branch",
  "user.branch_removed": "Removed branch",

  "branch.created": "Created branch",
  "branch.updated": "Updated branch",
  "branch.deactivated": "Deactivated branch",

  "payment.account_created": "Created payment account",
  "payment.account_updated": "Updated payment account",
  "payment.confirmed": "Confirmed payment",
  "payment.refunded": "Refunded payment",

  "inventory.stock_adjusted": "Adjusted stock",
  "inventory.transfer_created": "Created transfer",
  "inventory.transfer_dispatched": "Dispatched transfer",
  "inventory.transfer_received": "Received transfer",
  "inventory.discrepancy_flagged": "Flagged discrepancy",

  "pricing.changed": "Changed pricing",

  "promotion.created": "Created promotion",
  "promotion.updated": "Updated promotion",

  "platform.setting_changed": "Changed platform setting",
  "platform.api_client_created": "Created API client",
  "platform.api_client_updated": "Updated API client",
  "platform.api_client_revoked": "Revoked API client",
  "platform.api_client_auth_failed": "API client authentication failed",

  "auth.password_reset_requested": "Requested password reset",
  "staff.id_card_issued": "Issued staff ID card",
  "staff.id_card_regenerated": "Regenerated staff ID card",
  "staff.id_card_deactivated": "Deactivated staff ID card",
  "attendance.clock_in": "Clocked in",
  "attendance.clock_out": "Clocked out",

  "store.sync_dead_letter": "Sync dead letter",
  "store.sync_reconciled": "Reconciled sync",
};

function formatAction(action) {
  if (ACTION_LABELS[action]) {
    return ACTION_LABELS[action];
  }

  return (
    action
      ?.replace(/[._]/g, " ")
      .replace(/\b\w/g, (character) => character.toUpperCase()) ??
    "Unknown action"
  );
}

function formatDate(value) {
  if (!value) {
    return "—";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleString("en-KE", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function roleLabel(role) {
  return ROLE_LABELS[role] ?? role ?? "—";
}

function actorDisplay(log) {
  const name = log.actor_name || log.actor_email || roleLabel(log.actor_role);
  return name && name !== "—" ? name : "System";
}

function initials(name) {
  return (name || "?")
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function Modal({ log, onClose }) {
  if (!log) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl">
        <div className="px-6 py-5 border-b border-slate-800 flex items-center justify-between sticky top-0 bg-slate-900/95 backdrop-blur">
          <div>
            <p className="text-xs uppercase tracking-widest text-indigo-400">
              Audit event
            </p>

            <h2 className="text-lg font-bold text-white mt-1">
              {formatAction(log.action)}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 hover:text-white text-xl"
            aria-label="Close audit event details"
          >
            <RiCloseLine />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Detail label="Time" value={formatDate(log.created_at)} />

            <Detail
              label="Status"
              value={<StatusBadge status={log.status} />}
            />

            <Detail
              label="Actor"
              value={`${actorDisplay(log)}${
                log.actor_email && log.actor_email !== log.actor_name ? ` · ${log.actor_email}` : ""
              }`}
            />

            <Detail label="Role" value={roleLabel(log.actor_role)} />

            <Detail
              label="Tenant"
              value={log.tenant_name ?? "Platform-wide"}
            />

            <Detail label="Branch" value={log.branch_name ?? "—"} />

            <Detail
              label="Target"
              value={`${log.target_type ?? "—"}${
                log.target_id ? ` · ${log.target_id}` : ""
              }`}
            />

            <Detail
              label="IP address"
              value={log.ip_address ?? "—"}
            />

            <Detail
              label="Request ID"
              value={log.request_id ?? "—"}
            />
          </div>

          {log.failure_reason && (
            <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-4">
              <p className="text-xs uppercase tracking-wider text-red-400">
                Failure reason
              </p>

              <p className="text-sm text-red-200 mt-1">
                {log.failure_reason}
              </p>
            </div>
          )}

          <div>
            <p className="text-xs uppercase tracking-wider text-slate-500 mb-2">
              Changes / metadata
            </p>

            <pre className="rounded-xl border border-slate-800 bg-slate-950 p-4 overflow-x-auto text-xs leading-6 text-slate-300 whitespace-pre-wrap">
              {JSON.stringify(log.changes ?? {}, null, 2)}
            </pre>
          </div>

          {log.user_agent && (
            <Detail
              label="User agent"
              value={log.user_agent}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function Detail({ label, value }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3">
      <p className="text-[10px] uppercase tracking-wider text-slate-600">
        {label}
      </p>

      <div className="text-sm text-slate-200 mt-1 break-words">
        {value}
      </div>
    </div>
  );
}

export default function AuditLogsPage() {
  const [searchParams] = useSearchParams();
  const initialTenantId = searchParams.get("tenantId") || "";
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState([]);

  const [meta, setMeta] = useState({
    total: 0,
    page: 1,
    limit: 25,
    pages: 0,
  });

  const [tenants, setTenants] = useState([]);

  const [filters, setFilters] = useState({
    search: "",
    action: "",
    actorRole: "",
    tenantId: initialTenantId,
    status: "",
    dateFrom: "",
    dateTo: "",
  });

  const [draft, setDraft] = useState({
    search: "",
    action: "",
    actorRole: "",
    tenantId: initialTenantId,
    status: "",
    dateFrom: "",
    dateTo: "",
  });

  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);
  const [showFilters, setShowFilters] = useState(Boolean(initialTenantId));

  const load = useCallback(
    async (page = 1) => {
      setLoading(true);
      setError(null);

      try {
        const result = await platformApi.listAuditLogs({
          ...filters,
          page,
          limit: 25,
        });

        setLogs(Array.isArray(result?.data) ? result.data : []);

        setMeta(
          result?.meta ?? {
            total: 0,
            page,
            limit: 25,
            pages: 0,
          },
        );
      } catch (err) {
        setError(err?.message ?? "Unable to load audit logs.");
        setLogs([]);
      } finally {
        setLoading(false);
      }
    },
    [filters],
  );

  useEffect(() => {
    load(1);
  }, [load]);

  useEffect(() => {
    let mounted = true;

    platformApi
      .listUserOptions()
      .then((result) => {
        if (!mounted) {
          return;
        }

        setTenants(Array.isArray(result?.tenants) ? result.tenants : []);
      })
      .catch(() => {
        if (mounted) {
          setTenants([]);
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  function applyFilters(event) {
    event?.preventDefault();

    setFilters({
      ...draft,
    });
  }

  function clearFilters() {
    const empty = {
      search: "",
      action: "",
      actorRole: "",
      tenantId: "",
      status: "",
      dateFrom: "",
      dateTo: "",
    };

    setDraft(empty);
    setFilters(empty);
  }

  const hasFilters = Object.values(filters).some(Boolean);

  const pageButtons = useMemo(() => {
    const pages = [];

    const current = meta.page || 1;
    const total = meta.pages || 0;

    if (total <= 0) {
      return pages;
    }

    const start = Math.max(1, current - 2);
    const end = Math.min(total, current + 2);

    for (let page = start; page <= end; page += 1) {
      pages.push(page);
    }

    return pages;
  }, [meta.page, meta.pages]);

  const currentPage = meta.page || 1;
  const totalPages = meta.pages || 0;
  const totalEvents = meta.total || 0;
  const pageLimit = meta.limit || 25;

  const showingFrom =
    totalEvents > 0 ? (currentPage - 1) * pageLimit + 1 : 0;

  const showingTo =
    totalEvents > 0
      ? Math.min(currentPage * pageLimit, totalEvents)
      : 0;

  return (
    <div className="space-y-6">

      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-2 text-indigo-400 text-xs font-semibold uppercase tracking-widest">
            <RiShieldCheckLine />
            System / Security
          </div>

          <h1 className="text-2xl font-bold text-white mt-1">
            Audit Logs
          </h1>

          <p className="text-sm text-slate-500 mt-1 max-w-2xl">
            Immutable activity history for authentication, users, tenants,
            payments, operations and platform administration.
          </p>
        </div>

        <Button
          variant="secondary"
          icon={RiRefreshLine}
          onClick={() => load(currentPage)}
          loading={loading}
        >
          Refresh
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Summary
          icon={RiFileList3Line}
          label="Events"
          value={totalEvents.toLocaleString()}
        />

        <Summary
          icon={RiTimeLine}
          label="Current page"
          value={`${currentPage} / ${Math.max(totalPages, 1)}`}
        />

        <Summary
          icon={RiAlertLine}
          label="Failures shown"
          value={logs.filter(
            (log) => log.status === "failure",
          ).length}
        />
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 overflow-hidden">

        <div className="p-4 border-b border-slate-800 flex flex-col gap-3 lg:flex-row lg:items-center">
          <form
            onSubmit={applyFilters}
            className="flex-1 flex gap-2"
          >
            <div className="relative flex-1 max-w-xl">
              <RiSearchLine className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-600" />

              <Input
                value={draft.search}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    search: event.target.value,
                  }))
                }
                placeholder="Search actor, action, target, tenant, IP or request ID…"
                className="pl-9"
              />
            </div>

            <Button type="submit">
              Search
            </Button>
          </form>

          <Button
            variant={showFilters ? "primary" : "secondary"}
            icon={RiFilter3Line}
            onClick={() => setShowFilters((value) => !value)}
          >
            Filters {hasFilters ? "•" : ""}
          </Button>
        </div>


        {showFilters && (
          <form
            onSubmit={applyFilters}
            className="p-4 border-b border-slate-800 bg-slate-950/30"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <FormField label="Action">
                <select
                  value={draft.action}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      action: event.target.value,
                    }))
                  }
                  className="field"
                >
                  <option value="">All actions</option>

                  {Object.entries(ACTION_LABELS).map(
                    ([value, label]) => (
                      <option
                        key={value}
                        value={value}
                      >
                        {label}
                      </option>
                    ),
                  )}
                </select>
              </FormField>

              <FormField label="Actor role">
                <select
                  value={draft.actorRole}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      actorRole: event.target.value,
                    }))
                  }
                  className="field"
                >
                  <option value="">All roles</option>

                  {Object.entries(ROLE_LABELS).map(
                    ([value, label]) => (
                      <option
                        key={value}
                        value={value}
                      >
                        {label}
                      </option>
                    ),
                  )}
                </select>
              </FormField>

              <FormField label="Tenant">
                <select
                  value={draft.tenantId}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      tenantId: event.target.value,
                    }))
                  }
                  className="field"
                >
                  <option value="">All tenants</option>

                  {tenants.map((tenant) => {
                    const tenantId =
                      tenant.tenant_id ?? tenant.tenantId;

                    return (
                      <option
                        key={tenantId}
                        value={tenantId}
                      >
                        {tenant.name}
                      </option>
                    );
                  })}
                </select>
              </FormField>

              <FormField label="Status">
                <select
                  value={draft.status}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      status: event.target.value,
                    }))
                  }
                  className="field"
                >
                  <option value="">All statuses</option>
                  <option value="success">Success</option>
                  <option value="failure">Failure</option>
                </select>
              </FormField>

              <FormField label="From">
                <Input
                  type="date"
                  value={draft.dateFrom}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      dateFrom: event.target.value,
                    }))
                  }
                />
              </FormField>

              <FormField label="To">
                <Input
                  type="date"
                  value={draft.dateTo}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      dateTo: event.target.value,
                    }))
                  }
                />
              </FormField>

              <div className="sm:col-span-2 lg:col-span-2 flex items-end gap-2">
                <Button type="submit">
                  Apply filters
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  onClick={clearFilters}
                >
                  Clear
                </Button>
              </div>
            </div>
          </form>
        )}

        {error && (
          <ErrorState message={error} />
        )}


        {loading ? (
          <div className="p-5 space-y-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : logs.length === 0 ? (
          <EmptyState
            icon={RiFileList3Line}
            title="No audit events found."
            body={
              hasFilters
                ? "Try changing or clearing your filters."
                : "Activity will appear here as users interact with the platform."
            }
          />
        ) : (
          <>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-left">
                <thead className="bg-slate-950/50 border-b border-slate-800">
                  <tr className="text-[10px] uppercase tracking-wider text-slate-600">
                    <th className="px-5 py-3 font-semibold">
                      Time
                    </th>

                    <th className="px-5 py-3 font-semibold">
                      Actor
                    </th>

                    <th className="px-5 py-3 font-semibold">
                      Action
                    </th>

                    <th className="px-5 py-3 font-semibold">
                      Scope
                    </th>

                    <th className="px-5 py-3 font-semibold">
                      Target
                    </th>

                    <th className="px-5 py-3 font-semibold">
                      Status
                    </th>

                    <th className="px-5 py-3" />
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-800/80">
                  {logs.map((log) => (
                    <tr
                      key={log.audit_id}
                      className="hover:bg-slate-800/20 transition-colors"
                    >
                      <td className="px-5 py-4 whitespace-nowrap">
                        <p className="text-sm text-slate-300">
                          {formatDate(log.created_at)}
                        </p>

                        <p className="text-[10px] text-slate-600 font-mono mt-1">
                          {log.audit_id
                            ? log.audit_id.slice(0, 8)
                            : "—"}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-[10px] font-bold text-indigo-300">
                            {initials(actorDisplay(log))}
                          </div>

                          <div className="min-w-0">
                            <p className="text-sm text-slate-200 truncate max-w-[170px]">
                              {actorDisplay(log)}
                            </p>

                            <p className="text-[11px] text-slate-600">
                              {roleLabel(log.actor_role)}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <p className="text-sm font-medium text-slate-200">
                          {formatAction(log.action)}
                        </p>

                        <p className="text-[11px] text-slate-600 font-mono mt-1">
                          {log.action ?? "—"}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <p className="text-sm text-slate-300">
                          {log.tenant_name ?? "Platform-wide"}
                        </p>

                        {log.branch_name && (
                          <p className="text-[11px] text-slate-600 mt-1">
                            {log.branch_name}
                          </p>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <p className="text-sm text-slate-300">
                          {log.target_type ?? "—"}
                        </p>

                        {log.target_id && (
                          <p className="text-[10px] font-mono text-slate-600 mt-1">
                            {log.target_id.slice(0, 12)}…
                          </p>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <StatusBadge
                          status={log.status}
                        />
                      </td>


                      <td className="px-5 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => setSelected(log)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-400 hover:text-indigo-300"
                        >
                          Details
                          <RiArrowDownSLine />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="px-5 py-4 border-t border-slate-800 flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
              <p className="text-xs text-slate-600">
                Showing {showingFrom}–{showingTo} of{" "}
                {totalEvents.toLocaleString()} events
              </p>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => load(currentPage - 1)}
                  className="pageBtn"
                >
                  Previous
                </button>

                {pageButtons.map((page) => (
                  <button
                    type="button"
                    key={page}
                    onClick={() => load(page)}
                    className={`pageBtn ${
                      page === currentPage
                        ? "bg-indigo-600 text-white border-indigo-500"
                        : ""
                    }`}
                  >
                    {page}
                  </button>
                ))}

                <button
                  type="button"
                  disabled={
                    totalPages === 0 ||
                    currentPage >= totalPages
                  }
                  onClick={() => load(currentPage + 1)}
                  className="pageBtn"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </div>


      <Modal
        log={selected}
        onClose={() => setSelected(null)}
      />

      <style>{`
        .field {
          width: 100%;
          border-radius: 0.75rem;
          background: #020617;
          border: 1px solid #334155;
          padding: 0.625rem 0.75rem;
          font-size: 0.875rem;
          color: #e2e8f0;
          outline: none;
        }

        .field:focus {
          border-color: #6366f1;
        }

        .pageBtn {
          padding: 0.4rem 0.7rem;
          border-radius: 0.55rem;
          border: 1px solid #334155;
          background: #0f172a;
          color: #94a3b8;
          font-size: 0.75rem;
        }

        .pageBtn:hover:not(:disabled) {
          color: #e2e8f0;
          background: #1e293b;
        }

        .pageBtn:disabled {
          opacity: 0.35;
          cursor: not-allowed;
        }
      `}</style>
    </div>
  );
}

function Summary({ icon: Icon, label, value }) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 flex items-center gap-3">
      <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-300">
        <Icon />
      </div>

      <div>
        <p className="text-xs text-slate-600">
          {label}
        </p>

        <p className="text-lg font-bold text-white mt-0.5">
          {value}
        </p>
      </div>
    </div>
  );
}