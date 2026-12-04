import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  RiBankCardLine,
  RiBuildingLine,
  RiCheckLine,
  RiEditLine,
  RiKey2Line,
  RiRefreshLine,
  RiSearchLine,
  RiShieldCheckLine,
  RiAddLine,
  RiAlertLine,
  RiWebhookLine,
} from "react-icons/ri";

import Button from "../../components/ui/Button";
import PageHeader from "../../components/ui/PageHeader";
import {
  FormField,
  Input,
  Select,
} from "../../components/ui/FormField";
import StatusBadge from "../../components/ui/StatusBadge";
import Skeleton from "../../components/ui/Skeleton";
import { TablePagination } from "../../components/ui/DataTable";
import { platformApi } from "../../lib/api";

const PROVIDERS = [
  ["mpesa", "M-Pesa / Daraja"],
  ["kcb", "KCB"],
  ["equity", "Equity"],
  ["im_bank", "I&M Bank"],
  ["cash", "Cash"],
];

const MPESA_TX_TYPES = [
  ["CustomerPayBillOnline", "Paybill (CustomerPayBillOnline)"],
  ["CustomerBuyGoodsOnline", "Till / Buy Goods (CustomerBuyGoodsOnline)"],
];

const emptyForm = {
  tenantId: "",
  branchId: "",
  provider: "mpesa",
  accountName: "",
  merchantReference: "",
  isDefault: false,
  shortcode: "",
  passkey: "",
  transactionType: "CustomerPayBillOnline",
};

function providerLabel(value) {
  return PROVIDERS.find(([id]) => id === value)?.[1] ?? value;
}

function Metric({ label, value, icon: Icon }) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
      <div className="flex items-center justify-between">
        <span className="text-xs uppercase tracking-widest text-slate-500">
          {label}
        </span>
        <Icon className="text-indigo-400" />
      </div>

      <div className="stat-value mt-3">{value}</div>
    </div>
  );
}

function DarajaConfigCard() {
  const [environment, setEnvironment] = useState("sandbox");
  const [consumerKey, setConsumerKey] = useState("");
  const [consumerSecret, setConsumerSecret] = useState("");
  const [row, setRow] = useState(null);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(null);

  const load = useCallback(async () => {
    try {
      const list = await platformApi.listPaymentProviders();
      const rows = Array.isArray(list) ? list : list?.data ?? [];
      const match = rows.find(
        (item) => item.provider === "mpesa" && item.environment === environment,
      );
      setRow(match || null);
    } catch (err) {
      setError(err.message || "Could not load Daraja settings.");
    }
  }, [environment]);

  useEffect(() => {
    load();
  }, [load]);

  async function save(event) {
    event.preventDefault();
    setError(null);
    setSaved(null);
    const key = consumerKey.trim();
    const secret = consumerSecret.trim();
    if (!row?.credentialsConfigured && (!key || !secret)) {
      setError("Enter both the Daraja consumer key and consumer secret.");
      return;
    }
    if ((key && !secret) || (!key && secret)) {
      setError("Enter both the consumer key and consumer secret to rotate them.");
      return;
    }
    setBusy(true);
    try {
      const body = {
        provider: "mpesa",
        environment,
        status: "active",
      };
      if (key && secret) body.credentials = { consumerKey: key, consumerSecret: secret };
      await platformApi.savePaymentProvider(body);
      setConsumerKey("");
      setConsumerSecret("");
      setSaved("Daraja app saved. Test the connection, then STK can use this till.");
      await load();
    } catch (err) {
      setError(err.message || "Could not save Daraja settings.");
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    if (!row?.providerConfigId) {
      setError("Save Daraja credentials first, then test.");
      return;
    }
    setTesting(true);
    setError(null);
    setSaved(null);
    try {
      const result = await platformApi.testPaymentProvider(row.providerConfigId);
      setSaved(result?.message || (result?.ok ? "Daraja authenticated." : "Daraja test did not succeed."));
    } catch (err) {
      setError(err.message || "Daraja test failed.");
    } finally {
      setTesting(false);
    }
  }

  return (
    <form onSubmit={save} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
      <div>
        <p className="text-xs uppercase tracking-widest text-indigo-400">
          Platform Daraja
        </p>
        <h2 className="font-semibold text-white mt-1">M-Pesa app credentials</h2>
        <p className="text-sm text-slate-500 mt-1">
          Consumer key and consumer secret from the Safaricom Daraja app. These are not the till passkey.
        </p>
        {environment === "sandbox" && (
          <p className="text-sm text-amber-200 mt-2">
            Sandbox cannot send an STK prompt to a live 07 number. Switch this to production and use the salon’s real till to prompt phones such as 0796…
          </p>
        )}
        {row && !String(row.callbackUrl || "").startsWith("https://") && (
          <p className="text-sm text-amber-200 mt-2">
            Callback is not a public https URL. Set PUBLIC_API_BASE_URL on the API to an https origin Safaricom can reach, then save again.
          </p>
        )}
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <FormField label="Environment">
          <Select value={environment} onChange={(e) => setEnvironment(e.target.value)}>
            <option value="sandbox">Sandbox</option>
            <option value="production">Production</option>
          </Select>
        </FormField>
        <div className="flex flex-col justify-end text-xs text-slate-500 pb-1">
          {row?.credentialsConfigured
            ? `Saved · ${row.status}${row.lastTestStatus && row.lastTestStatus !== "never" ? ` · last test ${row.lastTestStatus}` : ""}`
            : "Not configured yet — STK prompts will fail until this is saved."}
        </div>
        <FormField
          label="Consumer key"
          required={!row?.credentialsConfigured}
          hint="Daraja app → Keys. Leave blank to keep the saved key."
        >
          <Input
            value={consumerKey}
            onChange={(e) => setConsumerKey(e.target.value)}
            placeholder="e.g. wkxdT6YabN3dR0pL..."
            autoComplete="off"
          />
        </FormField>
        <FormField
          label="Consumer secret"
          required={!row?.credentialsConfigured}
          hint="Daraja app → Keys. Leave blank to keep the saved secret."
        >
          <Input
            type="password"
            value={consumerSecret}
            onChange={(e) => setConsumerSecret(e.target.value)}
            placeholder="e.g. 2GkP9s..."
            autoComplete="new-password"
          />
        </FormField>
      </div>

      {error && <p className="text-sm text-red-300">{error}</p>}
      {saved && <p className="text-sm text-emerald-300">{saved}</p>}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={busy} icon={RiCheckLine}>
          Save Daraja app
        </Button>
        <Button type="button" variant="secondary" loading={testing} onClick={test}>
          Test connection
        </Button>
      </div>
    </form>
  );
}

function AccountModal({ account, tenants, onClose, onSaved }) {
  const editing = Boolean(account);

  const [form, setForm] = useState(() =>
    editing
      ? {
          tenantId: account.tenantId,
          branchId: account.branchId ?? "",
          provider: account.provider,
          accountName: account.accountName,
          merchantReference: account.merchantReference ?? "",
          isDefault: account.isDefault,
          isActive: account.isActive,
          shortcode: "",
          passkey: "",
          transactionType: "CustomerPayBillOnline",
        }
      : { ...emptyForm },
  );

  const [branches, setBranches] = useState([]);
  const [loadingBranches, setLoadingBranches] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const loadBranches = useCallback(async (tenantId) => {
    if (!tenantId) {
      setBranches([]);
      return;
    }

    setLoadingBranches(true);

    try {
      const data = await platformApi.getTenant(tenantId);
      setBranches(data?.branches ?? []);
    } catch {
      setBranches([]);
    } finally {
      setLoadingBranches(false);
    }
  }, []);

  useEffect(() => {
    loadBranches(form.tenantId);
  }, [form.tenantId, loadBranches]);

  function set(key, value) {
    setForm((prev) => ({
      ...prev,
      [key]: value,
    }));
  }

  async function submit(e) {
    e.preventDefault();

    setError(null);

    let credentials;
    if (form.provider === "mpesa") {
      const shortcode = form.shortcode.trim();
      const passkey = form.passkey.trim();
      if (!editing && (!shortcode || !passkey)) {
        setError("Enter the Lipa Na M-Pesa shortcode and passkey.");
        return;
      }
      if (editing && (shortcode || passkey) && (!shortcode || !passkey)) {
        setError("To replace the till, enter both the shortcode and the passkey.");
        return;
      }
      if (shortcode && passkey) {
        credentials = {
          shortcode,
          passkey,
          transactionType: form.transactionType || "CustomerPayBillOnline",
        };
      }
    } else if (!editing) {
      credentials = {};
    }

    setSaving(true);

    try {
      if (editing) {
        const body = {
          branchId: form.branchId || null,
          provider: form.provider,
          accountName: form.accountName.trim(),
          merchantReference: form.merchantReference.trim() || null,
          isDefault: Boolean(form.isDefault),
          isActive: Boolean(form.isActive),
        };

        if (credentials !== undefined) {
          body.credentials = credentials;
        }

        await platformApi.updatePaymentAccount(
          account.accountId,
          body,
        );
      } else {
        await platformApi.createPaymentAccount({
          tenantId: form.tenantId,
          branchId: form.branchId || null,
          provider: form.provider,
          accountName: form.accountName.trim(),
          merchantReference: form.merchantReference.trim() || null,
          isDefault: Boolean(form.isDefault),
          credentials,
        });
      }

      onSaved();
      onClose();
    } catch (err) {
      setError(err.message || "Unable to save payment account.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        onSubmit={submit}
        className="w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl"
      >
        <div className="px-6 py-5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-widest text-indigo-400">
              Tenant merchant account
            </p>

            <h2 className="text-lg font-bold text-white">
              {editing
                ? "Edit payment account"
                : "Configure payment account"}
            </h2>

            <p className="text-xs text-slate-500 mt-1">
              Tenant merchant configuration is separate from platform provider
              credentials.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:text-white hover:bg-slate-800 transition-colors text-xl"
          >
            ×
          </button>
        </div>

        <div className="p-6 space-y-5">
          {error && (
            <div className="rounded-xl border border-red-500/20 bg-red-500/10 text-red-300 px-4 py-3 text-sm flex gap-2">
              <RiAlertLine className="shrink-0 mt-0.5" />

              <span>{error}</span>
            </div>
          )}

          <div className="grid md:grid-cols-2 gap-4">
            <FormField label="Tenant" required>
              <Select
                value={form.tenantId}
                disabled={editing}
                onChange={(e) => {
                  set("tenantId", e.target.value);
                  set("branchId", "");
                }}
              >
                <option value="">Select tenant</option>

                {tenants.map((t) => (
                  <option key={t.tenantId} value={t.tenantId}>
                    {t.name} ({t.slug})
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField
              label="Branch scope"
              hint="Leave global to use this account across the tenant."
            >
              <Select
                value={form.branchId}
                disabled={loadingBranches}
                onChange={(e) => set("branchId", e.target.value)}
              >
                <option value="">All branches / tenant default</option>

                {branches.map((b) => (
                  <option key={b.branch_id} value={b.branch_id}>
                    {b.name}
                    {b.location_type === "warehouse"
                      ? " — Warehouse"
                      : ""}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label="Provider" required>
              <Select
                value={form.provider}
                onChange={(e) => set("provider", e.target.value)}
              >
                {PROVIDERS.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label="Account name" required>
              <Input
                value={form.accountName}
                onChange={(e) => set("accountName", e.target.value)}
                placeholder="Royal Beauty M-Pesa"
              />
            </FormField>

            <FormField label="Merchant / till / paybill reference">
              <Input
                value={form.merchantReference}
                onChange={(e) =>
                  set("merchantReference", e.target.value)
                }
                placeholder="e.g. 174379"
              />
            </FormField>
          </div>

          <div className="flex flex-wrap gap-5 text-sm text-slate-300">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.isDefault)}
                onChange={(e) => set("isDefault", e.target.checked)}
              />

              <span>Make default payment account</span>
            </label>

            {editing && (
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.isActive)}
                  onChange={(e) => set("isActive", e.target.checked)}
                />

                <span>Active</span>
              </label>
            )}
          </div>

          <FormField
            label={editing ? "Replace till credentials" : "Till credentials"}
            hint={
              editing
                ? "Leave both blank to keep the encrypted till. Existing secrets cannot be viewed."
                : "These belong to the salon till. Daraja app keys (consumer key / secret) are saved in Platform Daraja above."
            }
          >
            {form.provider === "mpesa" ? (
              <div className="grid md:grid-cols-2 gap-4">
                <FormField
                  label="Shortcode"
                  required={!editing}
                  hint="Paybill or till number from Daraja. Sandbox test paybill is often 174379."
                >
                  <Input
                    value={form.shortcode}
                    onChange={(e) => set("shortcode", e.target.value)}
                    placeholder="174379"
                    autoComplete="off"
                  />
                </FormField>
                <FormField
                  label="Passkey"
                  required={!editing}
                  hint="Lipa Na M-Pesa Online passkey from the Daraja app, not the consumer secret."
                >
                  <Input
                    type="password"
                    value={form.passkey}
                    onChange={(e) => set("passkey", e.target.value)}
                    placeholder="bfb279f9aa49c351..."
                    autoComplete="new-password"
                  />
                </FormField>
                <FormField
                  label="Transaction type"
                  hint="Use Paybill for a business number, or Till for Buy Goods."
                >
                  <Select
                    value={form.transactionType}
                    onChange={(e) => set("transactionType", e.target.value)}
                  >
                    {MPESA_TX_TYPES.map(([id, label]) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </FormField>
              </div>
            ) : (
              <p className="text-sm text-slate-500">
                This provider does not need till credentials in this form.
              </p>
            )}
          </FormField>

          <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-xs text-amber-300 flex gap-2">
            <RiShieldCheckLine className="shrink-0 mt-0.5" />

            <span>
              Existing secrets cannot be viewed. New credentials are encrypted
              before storage.
            </span>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-800 flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>

          <Button type="submit" loading={saving} icon={RiCheckLine}>
            {editing ? "Save changes" : "Configure account"}
          </Button>
        </div>
      </form>
    </div>
  );
}

export default function PlatformPaymentsPage() {
  const [searchParams] = useSearchParams();
  const [accounts, setAccounts] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [meta, setMeta] = useState(null);

  const [filters, setFilters] = useState({
    search: "",
    tenantId: searchParams.get("tenantId") || "",
    provider: "",
    status: "",
    page: 1,
    limit: 9,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [modal, setModal] = useState(null);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const query = Object.fromEntries(
        Object.entries(filters).filter(
          ([, value]) =>
            value !== "" &&
            value !== null &&
            value !== undefined,
        ),
      );

      const result = await platformApi.listPaymentAccounts(query);

      const data = result?.data ?? result;

      setAccounts(Array.isArray(data) ? data : []);
      setMeta(result?.meta ?? null);
      setTenants(result?.meta?.tenants ?? []);
    } catch (err) {
      setError(err.message || "Unable to load payment accounts.");
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  const stats = useMemo(
    () => ({
      tenants: tenants.length,

      configured: tenants.filter(
        (tenant) => tenant.accountCount > 0,
      ).length,

      active: Number(meta?.summary?.active ?? 0),

      defaults: Number(meta?.summary?.defaults ?? 0),
    }),
    [tenants, meta],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Platform / Payments"
        title="Tenant payments"
        lede="Merchant accounts, tills and paybills used by each tenant. Payment secrets remain under System Admin control."
        actions={(
          <>
            <Button
              variant="secondary"
              icon={RiRefreshLine}
              onClick={loadAccounts}
            >
              Refresh
            </Button>
            <Button
              icon={RiAddLine}
              onClick={() => setModal({ type: "create" })}
            >
              Configure tenant account
            </Button>
          </>
        )}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Metric
          label="Tenants"
          value={stats.tenants}
          icon={RiBuildingLine}
        />

        <Metric
          label="Configured"
          value={stats.configured}
          icon={RiBankCardLine}
        />

        <Metric
          label="Active accounts"
          value={stats.active}
          icon={RiCheckLine}
        />

        <Metric
          label="Default accounts"
          value={stats.defaults}
          icon={RiShieldCheckLine}
        />
      </div>

      <DarajaConfigCard />

      <section className="space-y-4">
        <div>
          <h2 className="font-semibold text-white">
            Tenant merchant accounts
          </h2>

          <p className="text-xs text-slate-500 mt-1">
            Tenant-specific merchant/till/paybill configuration that the
            provider adapter uses for transactions.
          </p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 grid md:grid-cols-2 xl:grid-cols-4 gap-3">
          <div className="relative">
            <RiSearchLine className="absolute left-3 top-3 text-slate-500" />

            <Input
              className="pl-9"
              value={filters.search}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  search: e.target.value,
                  page: 1,
                }))
              }
              placeholder="Search tenant or account"
            />
          </div>

          <Select
            value={filters.tenantId}
            onChange={(e) =>
              setFilters((f) => ({
                ...f,
                tenantId: e.target.value,
                page: 1,
              }))
            }
          >
            <option value="">All tenants</option>

            {tenants.map((t) => (
              <option key={t.tenantId} value={t.tenantId}>
                {t.name}
              </option>
            ))}
          </Select>

          <Select
            value={filters.provider}
            onChange={(e) =>
              setFilters((f) => ({
                ...f,
                provider: e.target.value,
                page: 1,
              }))
            }
          >
            <option value="">All providers</option>

            {PROVIDERS.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </Select>

          <Select
            value={filters.status}
            onChange={(e) =>
              setFilters((f) => ({
                ...f,
                status: e.target.value,
                page: 1,
              }))
            }
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
        </div>

        {error && (
          <div className="rounded-xl border border-red-500/20 bg-red-500/10 text-red-300 px-4 py-3 text-sm flex justify-between">
            <span className="flex gap-2">
              <RiAlertLine className="shrink-0 mt-0.5" />
              {error}
            </span>

            <button
              type="button"
              onClick={loadAccounts}
              className="font-semibold hover:text-white"
            >
              Retry
            </button>
          </div>
        )}

        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-white">
                Configured accounts
              </h3>

              <p className="text-xs text-slate-500 mt-1">
                Secrets are never displayed.
              </p>
            </div>

            <span className="text-xs text-slate-500">
              {meta?.total ?? 0} account(s)
            </span>
          </div>

          {loading ? (
            <div className="p-5 space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : accounts.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              No payment accounts match the current filters.
            </div>
          ) : (
            <div className="divide-y divide-slate-800">
              {accounts.map((account) => (
                <div
                  key={account.accountId}
                  className="px-5 py-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4 hover:bg-slate-800/30 transition-colors"
                >
                  <div className="min-w-0 flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center shrink-0">
                      <RiBankCardLine className="text-indigo-400" />
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-semibold text-slate-100">
                          {account.accountName}
                        </p>

                        {account.isDefault && (
                          <span className="text-[10px] uppercase tracking-widest text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 px-2 py-1 rounded-full">
                            Default
                          </span>
                        )}

                        <StatusBadge
                          status={
                            account.isActive ? "active" : "inactive"
                          }
                        />
                        <StatusBadge
                          status={account.verificationStatus || "unverified"}
                        />
                      </div>

                      <p className="text-sm text-slate-400 mt-1">
                        {account.tenantName} ·{" "}
                        {providerLabel(account.provider)}
                      </p>

                      <p className="text-xs text-slate-600 mt-1">
                        {account.branchName
                          ? `Branch: ${account.branchName}`
                          : "Tenant-wide"}

                        {account.merchantReference
                          ? ` · Ref: ${account.merchantReference}`
                          : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={RiEditLine}
                      onClick={() =>
                        setModal({
                          type: "edit",
                          account,
                        })
                      }
                    >
                      Edit
                    </Button>

                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={async () => {
                        try {
                          await platformApi.updatePaymentAccount(
                            account.accountId,
                            {
                              isActive: !account.isActive,
                            },
                          );

                          await loadAccounts();
                        } catch (err) {
                          setError(
                            err.message ||
                              "Unable to update payment account.",
                          );
                        }
                      }}
                    >
                      {account.isActive ? "Deactivate" : "Activate"}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        {meta?.pages > 1 && (
          <div className="rounded-xl border border-slate-800 bg-slate-900 px-4 py-3 sm:px-5">
            <TablePagination
              page={meta.page}
              pages={meta.pages}
              onPageChange={(page) => setFilters((current) => ({ ...current, page }))}
              label={`${((meta.page - 1) * meta.limit) + 1}–${Math.min(meta.page * meta.limit, meta.total)} of ${meta.total}`}
            />
          </div>
        )}
      </section>

      <div className="grid lg:grid-cols-3 gap-5">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <div className="flex gap-3">
            <RiKey2Line className="text-indigo-400 text-xl shrink-0" />

            <div>
              <h3 className="font-semibold text-white">
                Credential security
              </h3>

              <p className="text-sm text-slate-500 mt-1">
                Tenant credentials are encrypted. The UI can rotate secrets
                but cannot retrieve them.
              </p>
            </div>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <div className="flex gap-3">
            <RiWebhookLine className="text-indigo-400 text-xl shrink-0" />

            <div>
              <h3 className="font-semibold text-white">
                Webhook control
              </h3>

              <p className="text-sm text-slate-500 mt-1">
                Each provider has a stable callback path. Provider adapters
                validate and normalize callbacks before payment records are
                updated.
              </p>
            </div>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <div className="flex gap-3">
            <RiShieldCheckLine className="text-emerald-400 text-xl shrink-0" />

            <div>
              <h3 className="font-semibold text-white">
                Tenant isolation
              </h3>

              <p className="text-sm text-slate-500 mt-1">
                Tenant merchant accounts remain isolated. A payment intent
                resolves the tenant and active payment account before calling a
                provider.
              </p>
            </div>
          </div>
        </div>
      </div>

      {modal && (
        <AccountModal
          account={modal.account}
          tenants={tenants}
          onClose={() => setModal(null)}
          onSaved={loadAccounts}
        />
      )}

    </div>
  );
}
