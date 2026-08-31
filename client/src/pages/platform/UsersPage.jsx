import { useEffect, useState, useMemo, useCallback } from "react";
import { useSearchParams } from "react-router-dom";

import {
  RiAddLine,
  RiCheckLine,
  RiEditLine,
  RiKey2Line,
  RiRefreshLine,
  RiShieldUserLine,
  RiUserForbidLine,
  RiUserFollowLine,
} from "react-icons/ri";

import { TableShell, Table } from "../../components/ui/DataTable";
import Button from "../../components/ui/Button";
import StatusBadge from "../../components/ui/StatusBadge";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../components/ui/States";
import { FormField, Input } from "../../components/ui/FormField";
import { platformApi } from "../../lib/api";
import { useSession } from "../../stores/session";

const ROLE_LABELS = {
  system_admin: "System Admin",
  owner: "Owner",
  manager: "Manager",
  dispatch_officer: "Dispatch Officer",
  staff: "Staff",
};

const ROLE_STYLES = {
  system_admin: "bg-rose-500/10 border-rose-500/20 text-rose-300",
  owner: "bg-indigo-500/10 border-indigo-500/20 text-indigo-300",
  manager: "bg-violet-500/10 border-violet-500/20 text-violet-300",
  dispatch_officer: "bg-amber-500/10 border-amber-500/20 text-amber-300",
  staff: "bg-emerald-500/10 border-emerald-500/20 text-emerald-300",
};

const BRANCH_ROLES = new Set([
  "manager",
  "dispatch_officer",
  "staff",
]);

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

function Modal({ title, children, onClose, wide = false }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div
        className={`w-full ${
          wide ? "max-w-2xl" : "max-w-lg"
        } bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl my-8`}
      >
        <div className="px-6 py-5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-widest text-indigo-400">
              Platform / Users
            </p>

            <h2 className="text-lg font-bold text-white mt-1">
              {title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 hover:text-white text-xl"
            aria-label="Close"
          >
            ×
          </button>
        </div>

        {children}
      </div>
    </div>
  );
}

function RoleBadge({ role }) {
  return (
    <span
      className={`text-xs px-2 py-1 rounded-md border ${
        ROLE_STYLES[role] ?? ROLE_STYLES.staff
      }`}
    >
      {ROLE_LABELS[role] ?? role ?? "—"}
    </span>
  );
}

function BranchPicker({ branches, selected, onChange }) {
  if (!branches.length) {
    return (
      <p className="text-xs text-slate-500">
        No active branches are available for this tenant.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
      {branches.map((branch) => {
        const checked = selected.includes(branch.branch_id);

        return (
          <label
            key={branch.branch_id}
            className={`flex items-start gap-3 rounded-xl border px-3 py-2.5 cursor-pointer transition-colors ${
              checked
                ? "border-indigo-500/40 bg-indigo-500/10"
                : "border-slate-800 bg-slate-950/30 hover:border-slate-700"
            }`}
          >
            <input
              type="checkbox"
              checked={checked}
              onChange={() =>
                onChange(
                  checked
                    ? selected.filter(
                        (id) => id !== branch.branch_id,
                      )
                    : [...selected, branch.branch_id],
                )
              }
              className="mt-0.5 accent-indigo-500 focus:border-0 focus:outline-none"
            />

            <span className="min-w-0">
              <span className="block text-sm text-slate-200 truncate">
                {branch.name}
              </span>

              <span className="block text-xs text-slate-600 capitalize">
                {branch.location_type}
              </span>
            </span>
          </label>
        );
      })}
    </div>
  );
}

function CredentialsModal({ credentials, onClose }) {
  const [copied, setCopied] = useState(false);

  async function copyPassword() {
    try {
      if (navigator.clipboard && credentials?.password) {
        await navigator.clipboard.writeText(credentials.password);
        setCopied(true);

        setTimeout(() => {
          setCopied(false);
        }, 1800);
      }
    } catch {
      setCopied(false);
    }
  }

  return (
    <Modal
      title="Temporary credentials"
      onClose={onClose}
    >
      <div className="p-6 space-y-5">
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5">
          <p className="text-sm font-semibold text-amber-300">
            Save this password now
          </p>

          <p className="text-xs text-slate-500 mt-1">
            The temporary password is shown only once. The user will be
            required to change it after signing in.
          </p>
        </div>

        <div className="space-y-3">
          <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
            <p className="text-xs uppercase tracking-wider text-slate-600">
              Email
            </p>

            <p className="text-sm text-slate-200 mt-1">
              {credentials.email}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
            <p className="text-xs uppercase tracking-wider text-slate-600">
              Temporary password
            </p>

            <p className="font-mono text-lg text-white mt-1 break-all">
              {credentials.password}
            </p>
          </div>
        </div>

        <div
          className={`text-xs rounded-xl border px-4 py-3 ${
            credentials.notificationQueued
              ? "border-emerald-500/20 bg-emerald-500/5 text-emerald-300"
              : "border-amber-500/20 bg-amber-500/5 text-amber-300"
          }`}
        >
          {credentials.notificationQueued
            ? "Credential notification has been queued for delivery."
            : "The account was created, but the credential notification could not be queued. Share the temporary password securely."}
        </div>

        <div className="flex justify-end gap-3">
          <Button
            variant="secondary"
            onClick={onClose}
          >
            Close
          </Button>

          <Button
            icon={copied ? RiCheckLine : RiKey2Line}
            onClick={copyPassword}
          >
            {copied ? "Copied" : "Copy password"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function UserForm({
  user,
  tenants,
  branches,
  onClose,
  onSaved,
  onCredentials,
}) {
  const editing = Boolean(user);

  const [form, setForm] = useState({
    name: user?.name ?? "",
    email: user?.email ?? "",
    phone: user?.phone ?? "",
    role: user?.role ?? "owner",
    tenantId: user?.tenant_id ?? user?.tenantId ?? "",
    branchIds: user?.branch_ids ?? user?.branchIds ?? [],
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const tenantBranches = useMemo(
    () =>
      branches.filter(
        (branch) => branch.tenant_id === form.tenantId,
      ),
    [branches, form.tenantId],
  );

  const requiresBranches = BRANCH_ROLES.has(form.role);
  const isSystemAdmin = form.role === "system_admin";

  function setField(key, value) {
    setForm((current) => ({
      ...current,
      [key]: value,
    }));
  }

  function changeRole(role) {
    setForm((current) => ({
      ...current,
      role,
      tenantId:
        role === "system_admin"
          ? ""
          : current.tenantId,
      branchIds:
        role === "system_admin" || role === "owner"
          ? []
          : current.branchIds,
    }));
  }

  function changeTenant(tenantId) {
    setForm((current) => ({
      ...current,
      tenantId,
      branchIds: [],
    }));
  }

  async function submit(e) {
    e.preventDefault();

    setError(null);

    if (!form.name.trim()) {
      setError("Enter the user's full name.");
      return;
    }

    if (!form.email.trim()) {
      setError("Enter the user's email address.");
      return;
    }

    if (!isSystemAdmin && !form.tenantId) {
      setError("Select a tenant for this role.");
      return;
    }

    if (
      requiresBranches &&
      !form.branchIds.length
    ) {
      setError(
        "Select at least one branch for this role.",
      );
      return;
    }

    setSaving(true);

    try {
      const body = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        role: form.role,
        tenantId: isSystemAdmin
          ? null
          : form.tenantId,
        branchIds:
          isSystemAdmin || form.role === "owner"
            ? []
            : form.branchIds,
      };

      if (editing) {
        await platformApi.updateSystemUser(
          user.user_id ?? user.userId,
          body,
        );
      } else {
        const result =
          await platformApi.createSystemUser({
            ...body,
            email: form.email.trim(),
          });

        onCredentials({
          email: result.email ?? form.email,
          password: result.generatedPassword,
          notificationQueued: Boolean(
            result.notification?.queued,
          ),
        });
      }

      await onSaved();
      onClose();
    } catch (err) {
      setError(
        err.message ?? "Unable to save user",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title={editing ? "Edit user" : "Create user"}
      onClose={onClose}
      wide
    >
      <form
        onSubmit={submit}
        className="p-6 space-y-5"
      >
        {error && <ErrorState message={error} />}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            label="Full name"
            required
          >
            <Input
              value={form.name}
              onChange={(e) =>
                setField("name", e.target.value)
              }
              placeholder="Jane Doe"
              required
            />
          </FormField>

          <FormField
            label="Email"
            required
            hint={
              editing
                ? "Login identity."
                : "Credentials will be sent to this address."
            }
          >
            <Input
              type="email"
              value={form.email}
              disabled={editing}
              onChange={(e) =>
                setField("email", e.target.value)
              }
              placeholder="jane@example.com"
              required
            />
          </FormField>

          <FormField label="Phone">
            <Input
              value={form.phone}
              onChange={(e) =>
                setField("phone", e.target.value)
              }
              placeholder="+254 7xx xxx xxx"
            />
          </FormField>

          <FormField
            label="Role"
            required
          >
            <select
              value={form.role}
              onChange={(e) =>
                changeRole(e.target.value)
              }
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-slate-200 focus:border-indigo-500 focus:outline-none"
            >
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
        </div>

        {!isSystemAdmin && (
          <FormField
            label="Tenant"
            required
          >
            <select
              value={form.tenantId}
              onChange={(e) =>
                changeTenant(e.target.value)
              }
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-slate-200 focus:border-indigo-500 focus:outline-none"
              required
            >
              <option value="">
                Select tenant…
              </option>

              {tenants.map((tenant) => (
                <option
                  key={tenant.tenant_id}
                  value={tenant.tenant_id}
                >
                  {tenant.name}
                </option>
              ))}
            </select>
          </FormField>
        )}

        {requiresBranches &&
          form.tenantId && (
            <FormField
              label="Branch assignments"
              required
              hint="Users only see and operate within their assigned branches."
            >
              <BranchPicker
                branches={tenantBranches}
                selected={form.branchIds}
                onChange={(ids) =>
                  setField("branchIds", ids)
                }
              />
            </FormField>
          )}

        <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/5 px-4 py-3 text-xs text-indigo-300">
          {isSystemAdmin
            ? "System Admin has platform-wide access and does not belong to a tenant or branch."
            : form.role === "owner"
              ? "Owners belong to one tenant and automatically have access to all of its branches."
              : "Managers, Dispatch Officers and Staff must be assigned to one or more branches."}
        </div>

        {!editing && (
          <div className="rounded-xl border border-slate-800 bg-slate-950/50 px-4 py-3 text-xs text-slate-500">
            A secure temporary password will be
            generated automatically. It will be
            displayed once after creation and sent
            through the credential notification.
          </div>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
          >
            Cancel
          </Button>

          <Button
            type="submit"
            loading={saving}
          >
            {editing
              ? "Save changes"
              : "Create user"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ResetPasswordModal({
  user,
  onClose,
  onCredentials,
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  async function submit() {
    setSaving(true);
    setError(null);

    try {
      const result =
        await platformApi.resetSystemUserPassword(
          user.user_id ?? user.userId,
        );

      onCredentials({
        email: user.email,
        password: result.generatedPassword,
        notificationQueued: Boolean(
          result.notification?.queued,
        ),
      });

      onClose();
    } catch (err) {
      setError(
        err.message ??
          "Unable to reset password",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title="Reset password"
      onClose={onClose}
    >
      <div className="p-6 space-y-5">
        {error && <ErrorState message={error} />}

        <div className="text-sm text-slate-400">
          Generate a new temporary password for{" "}
          <span className="text-slate-200 font-semibold">
            {user.name}
          </span>
          .
        </div>

        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-xs text-amber-300">
          The new password will be sent in a
          credential notification and the user will
          be forced to change it on the next login.
        </div>

        <div className="flex justify-end gap-3">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
          >
            Cancel
          </Button>

          <Button
            type="button"
            loading={saving}
            icon={RiKey2Line}
            onClick={submit}
          >
            Generate password
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export default function UsersPage() {
  const { user: currentUser } = useSession();
  const [searchParams] = useSearchParams();

  const [loading, setLoading] =
    useState(true);

  const [rows, setRows] = useState([]);

  const [meta, setMeta] = useState({
    total: 0,
    page: 1,
    pages: 1,
    limit: 20,
  });

  const [options, setOptions] = useState({
    tenants: [],
    branches: [],
  });

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [role, setRole] = useState("");
  const [tenantId, setTenantId] = useState(
    searchParams.get("tenantId") || "",
  );

  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [modal, setModal] = useState(null);
  const [credentials, setCredentials] =
    useState(null);

  const loadOptions = useCallback(
    async () => {
      try {
        const result =
          await platformApi.listUserOptions();

        setOptions(
          result ?? {
            tenants: [],
            branches: [],
          },
        );
      } catch (err) {
        setError(
          err.message ??
            "Failed to load user options",
        );
      }
    },
    [],
  );


  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const result =
        await platformApi.listSystemUsers({
          page: meta.page,
          limit: meta.limit,
          search:
            search.trim() || undefined,
          status:
            status || undefined,
          role:
            role || undefined,
          tenantId:
            tenantId || undefined,
        });

      setRows(
        Array.isArray(result)
          ? result
          : result?.data ?? [],
      );

      if (result?.meta) {
        setMeta(result.meta);
      }
    } catch (err) {
      setError(
        err.message ??
          "Failed to load users",
      );
    } finally {
      setLoading(false);
    }
  }, [
    meta.page,
    meta.limit,
    search,
    status,
    role,
    tenantId,
  ]);


  useEffect(() => {
    load();
  }, [load]);


  useEffect(() => {
    loadOptions();
  }, [loadOptions]);

  async function changeStatus(
    row,
    nextStatus,
  ) {
    const userId =
      row.user_id ?? row.userId;


    if (userId === currentUser?.id) {
      return;
    }

    setBusyId(userId);
    setError(null);

    try {
      await platformApi.updateSystemUser(
        userId,
        {
          status: nextStatus,
        },
      );

      await load();
    } catch (err) {
      setError(
        err.message ??
          "Failed to update user status",
      );
    } finally {
      setBusyId(null);
    }
  }

  const stats = useMemo(
    () => ({
      total: meta.total,

      active: rows.filter(
        (row) => row.status === "active",
      ).length,

      admins: rows.filter(
        (row) =>
          row.role === "system_admin",
      ).length,

      tenants: new Set(
        rows
          .map((row) => row.tenant_id)
          .filter(Boolean),
      ).size,
    }),
    [meta.total, rows],
  );

  const cols = useMemo(
    () => [
      {
        key: "name",
        label: "User",

        render: (row) => (
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center shrink-0">
              <RiShieldUserLine className="text-indigo-400" />
            </div>

            <div className="min-w-0">
              <p className="font-medium text-slate-200 truncate">
                {row.name}
              </p>

              <p className="text-xs text-slate-500 truncate">
                {row.email}
              </p>
            </div>
          </div>
        ),
      },

      {
        key: "role",
        label: "Role",

        render: (row) => (
          <RoleBadge role={row.role} />
        ),
      },

      {
        key: "tenant",
        label: "Tenant / Branches",

        render: (row) => (
          <div className="min-w-0">
            <p className="text-sm text-slate-300 truncate">
              {row.tenant_name ??
                "Platform"}
            </p>

            <p className="text-xs text-slate-600 truncate">
              {row.branch_names ||
                (row.role === "owner"
                  ? "All branches"
                  : "—")}
            </p>
          </div>
        ),
      },

      {
        key: "status",
        label: "Status",

        render: (row) => (
          <StatusBadge
            status={row.status}
          />
        ),
      },

      {
        key: "created_at",
        label: "Created",

        render: (row) =>
          fmtDate(row.created_at),
      },

      {
        key: "actions",
        label: "",

        render: (row) => {
          const id =
            row.user_id ?? row.userId;

          const self =
            id === currentUser?.id;

          const busy = busyId === id;

          return (
            <div className="flex items-center justify-end gap-1">
              <button
                type="button"
                aria-label="Edit user"
                onClick={() =>
                  setModal({
                    type: "edit",
                    user: row,
                  })
                }
                className="p-1.5 rounded-lg text-slate-600 hover:text-indigo-400 hover:bg-indigo-500/10"
              >
                <RiEditLine />
              </button>

              <button
                type="button"
                aria-label="Reset password"
                onClick={() =>
                  setModal({
                    type: "password",
                    user: row,
                  })
                }
                className="p-1.5 rounded-lg text-slate-600 hover:text-indigo-400 hover:bg-indigo-500/10"
              >
                <RiKey2Line />
              </button>

              {!self &&
                (row.status ===
                "active" ? (
                  <button
                    type="button"
                    disabled={busy}
                    aria-label="Suspend user"
                    onClick={() =>
                      changeStatus(
                        row,
                        "suspended",
                      )
                    }
                    className="p-1.5 rounded-lg text-slate-600 hover:text-amber-400 hover:bg-amber-500/10 disabled:opacity-40"
                  >
                    <RiUserForbidLine />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    aria-label="Activate user"
                    onClick={() =>
                      changeStatus(
                        row,
                        "active",
                      )
                    }
                    className="p-1.5 rounded-lg text-slate-600 hover:text-emerald-400 hover:bg-emerald-500/10 disabled:opacity-40"
                  >
                    <RiUserFollowLine />
                  </button>
                ))}
            </div>
          );
        },
      },
    ],
    [
      currentUser?.id,
      busyId,
    ],
  );

  if (loading && rows.length === 0) {
    return (
      <LoadingState label="Loading users…" />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-widest text-indigo-400">
            Platform / Administration
          </p>

          <h1 className="text-2xl font-bold text-white mt-1">
            Users
          </h1>

          <p className="text-sm text-slate-500 mt-1">
            Manage platform administrators,
            owners, managers, dispatch officers
            and staff.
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
            onClick={() =>
              setModal({
                type: "create",
              })
            }
          >
            Add User
          </Button>
        </div>
      </div>

      {error && (
        <ErrorState message={error} />
      )}

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <p className="text-xs uppercase tracking-widest text-slate-500">
            Total users
          </p>

          <p className="text-2xl font-bold text-white mt-2">
            {stats.total}
          </p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <p className="text-xs uppercase tracking-widest text-slate-500">
            Active on this page
          </p>

          <p className="text-2xl font-bold text-white mt-2">
            {stats.active}
          </p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <p className="text-xs uppercase tracking-widest text-slate-500">
            System Admins
          </p>

          <p className="text-2xl font-bold text-white mt-2">
            {stats.admins}
          </p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <p className="text-xs uppercase tracking-widest text-slate-500">
            Tenants represented
          </p>

          <p className="text-2xl font-bold text-white mt-2">
            {stats.tenants}
          </p>
        </div>
      </div>

      <TableShell
        search={search}
        onSearch={(value) => {
          setMeta((current) => ({
            ...current,
            page: 1,
          }));

          setSearch(value);
        }}
        action={
          <div className="ml-auto flex gap-2">
            <select
              value={role}
              onChange={(e) => {
                setMeta((current) => ({
                  ...current,
                  page: 1,
                }));

                setRole(e.target.value);
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-950/40 border border-slate-700 text-sm text-slate-300 focus:border-indigo-500 focus:outline-none"
            >
              <option value="">
                All roles
              </option>

              {Object.entries(
                ROLE_LABELS,
              ).map(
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

            <select
              value={tenantId}
              onChange={(e) => {
                setMeta((current) => ({
                  ...current,
                  page: 1,
                }));
                setTenantId(e.target.value);
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-950/40 border border-slate-700 text-sm text-slate-300 focus:border-indigo-500 focus:outline-none max-w-[12rem]"
            >
              <option value="">All tenants</option>
              {(options.tenants ?? []).map((tenant) => (
                <option
                  key={tenant.tenant_id ?? tenant.tenantId}
                  value={tenant.tenant_id ?? tenant.tenantId}
                >
                  {tenant.name}
                </option>
              ))}
            </select>

            <select
              value={status}
              onChange={(e) => {
                setMeta((current) => ({
                  ...current,
                  page: 1,
                }));

                setStatus(e.target.value);
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-950/40 border border-slate-700 text-sm text-slate-300 focus:border-indigo-500 focus:outline-none"
            >
              <option value="">
                All statuses
              </option>

              <option value="active">
                Active
              </option>

              <option value="suspended">
                Suspended
              </option>

              <option value="inactive">
                Inactive
              </option>
            </select>
          </div>
        }
      >
        {rows.length === 0 ? (
          <EmptyState
            icon={RiShieldUserLine}
            title="No users found."
            body={
              search
                ? "Try a different search."
                : "Create the first user."
            }
          />
        ) : (
          <Table
            cols={cols}
            rows={rows}
          />
        )}
      </TableShell>

      {meta.pages > 1 && (
        <div className="flex items-center justify-between text-sm text-slate-500">
          <span>
            Page {meta.page} of{" "}
            {meta.pages}
          </span>

          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={meta.page <= 1}
              onClick={() =>
                setMeta((current) => ({
                  ...current,
                  page:
                    current.page - 1,
                }))
              }
            >
              Previous
            </Button>

            <Button
              variant="secondary"
              size="sm"
              disabled={
                meta.page >= meta.pages
              }
              onClick={() =>
                setMeta((current) => ({
                  ...current,
                  page:
                    current.page + 1,
                }))
              }
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {modal?.type === "create" && (
        <UserForm
          tenants={options.tenants}
          branches={options.branches}
          onClose={() =>
            setModal(null)
          }
          onSaved={load}
          onCredentials={
            setCredentials
          }
        />
      )}

      {modal?.type === "edit" && (
        <UserForm
          user={modal.user}
          tenants={options.tenants}
          branches={options.branches}
          onClose={() =>
            setModal(null)
          }
          onSaved={load}
          onCredentials={
            setCredentials
          }
        />
      )}

      {modal?.type === "password" && (
        <ResetPasswordModal
          user={modal.user}
          onClose={() =>
            setModal(null)
          }
          onCredentials={
            setCredentials
          }
        />
      )}

      {credentials && (
        <CredentialsModal
          credentials={credentials}
          onClose={() =>
            setCredentials(null)
          }
        />
      )}
    </div>
  );
}