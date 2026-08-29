import { useCallback, useEffect, useMemo, useState } from "react";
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
  RiSettings5Line,
  RiTestTubeLine,
  RiWebhookLine,
} from "react-icons/ri";

import Button from "../../components/ui/Button";
import {
  FormField,
  Input,
  Select,
  Textarea,
} from "../../components/ui/FormField";
import StatusBadge from "../../components/ui/StatusBadge";
import Skeleton from "../../components/ui/Skeleton";
import { platformApi } from "../../lib/api";

const PROVIDERS = [
  ["mpesa", "M-Pesa / Daraja"],
  ["kcb", "KCB"],
  ["equity", "Equity"],
  ["im_bank", "I&M Bank"],
  ["cash", "Cash"],
];

const emptyForm = {
  tenantId: "",
  branchId: "",
  provider: "mpesa",
  accountName: "",
  merchantReference: "",
  isDefault: false,
  credentialsText: '{\n  "consumerKey": "",\n  "consumerSecret": ""\n}',
};

function providerLabel(value) {
  return PROVIDERS.find(([id]) => id === value)?.[1] ?? value;
}

function providerDefinition(value) {
  return PROVIDERS.find(([id]) => id === value);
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

      <div className="text-2xl font-bold text-white mt-3">{value}</div>
    </div>
  );
}

function ProviderConfigModal({ config, onClose, onSaved }) {
  const editing = Boolean(config?.providerConfigId);

  const [form, setForm] = useState(() => ({
    provider: config?.provider ?? "mpesa",
    environment: config?.environment ?? "sandbox",
    status: config?.status ?? "inactive",
    credentialsText: "",
    webhookSecret: "",
  }));

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState(null);
  const [testResult, setTestResult] = useState(null);

  const set = (key, value) => {
    setForm((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const currentName =
    providerDefinition(form.provider)?.[1] ?? form.provider;

  async function save(e) {
    e.preventDefault();

    setError(null);
    setTestResult(null);

    let credentials;

    if (form.credentialsText.trim()) {
      try {
        credentials = JSON.parse(form.credentialsText);
      } catch {
        setError("Provider credentials must be valid JSON.");
        return;
      }
    }

    if (!editing && !credentials) {
      setError(
        "Enter the provider credentials before creating this configuration.",
      );
      return;
    }

    setSaving(true);

    try {
      await platformApi.savePaymentProvider({
        provider: form.provider,
        environment: form.environment,
        status: form.status,
        ...(credentials !== undefined ? { credentials } : {}),
        ...(form.webhookSecret.trim()
          ? { webhookSecret: form.webhookSecret.trim() }
          : {}),
      });

      onSaved();
      onClose();
    } catch (err) {
      setError(err.message || "Unable to save provider configuration.");
    } finally {
      setSaving(false);
    }
  }

  async function test() {
    if (!config?.providerConfigId) {
      setError(
        "Save the provider configuration first, then test the connection.",
      );
      return;
    }

    setTesting(true);
    setError(null);
    setTestResult(null);

    try {
      const result = await platformApi.testPaymentProvider(
        config.providerConfigId,
      );

      setTestResult(result);
      onSaved();
    } catch (err) {
      setError(err.message || "Connection test failed.");
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        onSubmit={save}
        className="w-full max-w-3xl max-h-[94vh] overflow-y-auto bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl"
      >
        <div className="px-6 py-5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-widest text-indigo-400">
              Platform payment provider
            </p>

            <h2 className="text-lg font-bold text-white">
              {editing ? `Configure ${currentName}` : "Configure provider"}
            </h2>

            <p className="text-xs text-slate-500 mt-1">
              Platform credentials power provider adapters. Tenant merchant
              credentials remain on their payment accounts.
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

        <div className="p-6 space-y-6">
          {error && (
            <div className="rounded-xl border border-red-500/20 bg-red-500/10 text-red-300 px-4 py-3 text-sm flex gap-2">
              <RiAlertLine className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {testResult && (
            <div
              className={`rounded-xl border px-4 py-3 text-sm flex gap-2 ${
                testResult.ok
                  ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-300"
                  : "border-amber-500/20 bg-amber-500/10 text-amber-300"
              }`}
            >
              <RiTestTubeLine className="shrink-0 mt-0.5" />

              <span>
                {testResult.message ||
                  (testResult.ok
                    ? "Connection successful."
                    : "Connection test failed.")}
              </span>
            </div>
          )}

          <div className="grid md:grid-cols-3 gap-4">
            <FormField label="Provider" required>
              <Select
                value={form.provider}
                disabled={editing}
                onChange={(e) => set("provider", e.target.value)}
              >
                {PROVIDERS.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label="Environment" required>
              <Select
                value={form.environment}
                onChange={(e) => set("environment", e.target.value)}
              >
                <option value="sandbox">Sandbox</option>
                <option value="production">Production</option>
              </Select>
            </FormField>

            <FormField label="Status" required>
              <Select
                value={form.status}
                onChange={(e) => set("status", e.target.value)}
              >
                <option value="inactive">Inactive</option>
                <option value="active">Active</option>
              </Select>
            </FormField>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-950/40 p-5 space-y-4">
            <div className="flex items-start gap-3">
              <RiKey2Line className="text-indigo-400 text-xl mt-0.5 shrink-0" />

              <div>
                <h3 className="font-semibold text-white">
                  Provider credentials
                </h3>

                <p className="text-xs text-slate-500 mt-1">
                  Stored encrypted. Existing secrets are never read back to
                  this page.
                </p>
              </div>
            </div>

            <FormField
              label={
                editing
                  ? "Rotate provider credentials"
                  : "Provider credentials"
              }
              required={!editing}
              hint={
                editing
                  ? "Leave blank to keep the existing encrypted credentials."
                  : form.provider === "mpesa"
                    ? "M-Pesa/Daraja requires consumerKey and consumerSecret."
                    : "Enter the credential object required by the provider adapter."
              }
            >
              <Textarea
                rows={8}
                value={form.credentialsText}
                onChange={(e) => set("credentialsText", e.target.value)}
                spellCheck="false"
                placeholder={
                  form.provider === "mpesa"
                    ? '{"consumerKey":"...","consumerSecret":"..."}'
                    : '{"key":"..."}'
                }
              />
            </FormField>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-950/40 p-5 space-y-4">
            <div className="flex items-start gap-3">
              <RiWebhookLine className="text-indigo-400 text-xl mt-0.5 shrink-0" />

              <div>
                <h3 className="font-semibold text-white">
                  Webhook / callback
                </h3>

                <p className="text-xs text-slate-500 mt-1">
                  The callback path is provider-specific. Never expose webhook
                  signing secrets in the browser.
                </p>
              </div>
            </div>

            <FormField
              label="Callback URL"
              hint="Generated by the backend. Configure this URL at the payment provider."
            >
              <Input
                readOnly
                value={
                  config?.callbackUrl ||
                  `${window.location.origin}/api/v1/webhooks/payments/${form.provider}`
                }
              />
            </FormField>

            <FormField
              label={editing ? "Rotate webhook secret" : "Webhook secret"}
              hint={
                editing
                  ? "Optional. Leave blank to keep the existing secret."
                  : "Optional for providers that support signed webhooks."
              }
            >
              <Input
                type="password"
                autoComplete="new-password"
                value={form.webhookSecret}
                onChange={(e) => set("webhookSecret", e.target.value)}
                placeholder="***********"
              />
            </FormField>
          </div>

          {editing && (
            <div className="rounded-xl border border-slate-800 p-4 grid md:grid-cols-3 gap-4 text-sm">
              <div>
                <p className="text-xs text-slate-500">Credentials</p>
                <p className="text-slate-200 mt-1">
                  {config.credentialsConfigured
                    ? "Configured"
                    : "Not configured"}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500">Last test</p>
                <p className="text-slate-200 mt-1">
                  {config.lastTestStatus || "Not tested"}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500">Last tested</p>
                <p className="text-slate-200 mt-1">
                  {config.lastTestedAt
                    ? new Date(config.lastTestedAt).toLocaleString()
                    : "Never"}
                </p>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-xs text-amber-300 flex gap-2">
            <RiShieldCheckLine className="shrink-0 mt-0.5" />

            <span>
              Production credentials must only be entered over HTTPS. Never
              place provider secrets in source code, screenshots, logs,
              frontend bundles or support tickets.
            </span>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-800 flex justify-between gap-3">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>

          <div className="flex gap-2">
            {editing && (
              <Button
                type="button"
                variant="ghost"
                icon={RiTestTubeLine}
                loading={testing}
                onClick={test}
              >
                Test connection
              </Button>
            )}

            <Button type="submit" loading={saving} icon={RiCheckLine}>
              {editing ? "Save provider" : "Configure provider"}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}

function ProviderCard({ config, onConfigure, onTest }) {
  const active = config.status === "active";
  const testOk = config.lastTestStatus === "success";
  const unsupported = config.lastTestStatus === "not_supported";

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
            <RiSettings5Line className="text-indigo-400 text-xl" />
          </div>

          <div>
            <h3 className="font-semibold text-white">
              {config.providerName}
            </h3>

            <p className="text-xs text-slate-500 mt-1">
              {config.environment === "production"
                ? "Production"
                : "Sandbox"}
            </p>
          </div>
        </div>

        <StatusBadge status={active ? "active" : "inactive"} />
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
        <div>
          <p className="text-xs text-slate-500">Credentials</p>

          <p className="text-slate-200 mt-1">
            {config.credentialsConfigured ? "Configured" : "Missing"}
          </p>
        </div>

        <div>
          <p className="text-xs text-slate-500">Connection</p>

          <p
            className={`${
              testOk
                ? "text-emerald-300"
                : unsupported
                  ? "text-slate-300"
                  : "text-amber-300"
            } mt-1`}
          >
            {testOk
              ? "Passed"
              : unsupported
                ? "Not implemented"
                : config.lastTestStatus === "failed"
                  ? "Failed"
                  : "Not tested"}
          </p>
        </div>
      </div>

      <div
        className="mt-4 text-xs text-slate-600 truncate"
        title={config.callbackUrl}
      >
        Callback: {config.callbackUrl}
      </div>

      <div className="mt-5 flex gap-2">
        <Button
          size="sm"
          variant="ghost"
          icon={RiEditLine}
          onClick={() => onConfigure(config)}
        >
          Configure
        </Button>

        {config.providerConfigId && (
          <Button
            size="sm"
            variant="secondary"
            icon={RiTestTubeLine}
            onClick={() => onTest(config)}
          >
            Test
          </Button>
        )}
      </div>
    </div>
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
          credentialsText: "",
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

    if (!editing || form.credentialsText.trim()) {
      try {
        credentials = JSON.parse(form.credentialsText);
      } catch {
        setError("Credentials must be valid JSON.");
        return;
      }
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
            label={
              editing
                ? "Rotate tenant credentials"
                : "Tenant merchant credentials"
            }
            required={!editing}
            hint={
              editing
                ? "Leave blank to keep the encrypted credentials."
                : "Use credentials required by this tenant/provider account. Platform Daraja app credentials are configured above."
            }
          >
            <Textarea
              rows={8}
              value={form.credentialsText}
              onChange={(e) =>
                set("credentialsText", e.target.value)
              }
              spellCheck="false"
              placeholder={'{"shortcode":"...","passkey":"..."}'}
            />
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
  const [accounts, setAccounts] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [meta, setMeta] = useState(null);
  const [providerConfigs, setProviderConfigs] = useState([]);

  const [filters, setFilters] = useState({
    search: "",
    tenantId: "",
    provider: "",
    status: "",
    page: 1,
    limit: 25,
  });

  const [loading, setLoading] = useState(true);
  const [providersLoading, setProvidersLoading] = useState(true);

  const [error, setError] = useState(null);
  const [providerError, setProviderError] = useState(null);

  const [modal, setModal] = useState(null);
  const [providerModal, setProviderModal] = useState(null);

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

  const loadProviders = useCallback(async () => {
    setProvidersLoading(true);
    setProviderError(null);

    try {
      const data = await platformApi.listPaymentProviders();

      setProviderConfigs(Array.isArray(data) ? data : []);
    } catch (err) {
      setProviderError(
        err.message || "Unable to load provider configuration.",
      );
    } finally {
      setProvidersLoading(false);
    }
  }, []);

  const load = useCallback(async () => {
    await Promise.all([loadAccounts(), loadProviders()]);
  }, [loadAccounts, loadProviders]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  useEffect(() => {
    loadProviders();
  }, [loadProviders]);

  const stats = useMemo(
    () => ({
      tenants: tenants.length,

      configured: tenants.filter(
        (tenant) => tenant.accountCount > 0,
      ).length,

      active: accounts.filter((account) => account.isActive).length,

      defaults: accounts.filter(
        (account) => account.isDefault && account.isActive,
      ).length,
    }),
    [tenants, accounts],
  );

  const productionProviders = providerConfigs.filter(
    (config) => config.environment === "production",
  );

  async function testProvider(config) {
    try {
      const result = await platformApi.testPaymentProvider(
        config.providerConfigId,
      );

      if (!result.ok) {
        setProviderError(
          result.message || "Provider connection test failed.",
        );
      } else {
        setProviderError(null);
      }

      await loadProviders();
    } catch (err) {
      setProviderError(
        err.message || "Provider connection test failed.",
      );
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-indigo-400">
            Platform / Payments
          </p>

          <h1 className="text-2xl font-bold text-white mt-1">
            Payment infrastructure
          </h1>

          <p className="text-sm text-slate-500 mt-1">
            Configure platform providers, tenant merchant accounts and webhook
            connectivity. Payment secrets remain under System Admin control.
          </p>
        </div>

        <div className="flex gap-2">
          <Button
            variant="secondary"
            icon={RiRefreshLine}
            onClick={load}
          >
            Refresh
          </Button>

          <Button
            icon={RiAddLine}
            onClick={() => setModal({ type: "create" })}
          >
            Configure tenant account
          </Button>
        </div>
      </div>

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

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-semibold text-white">
              Provider configuration
            </h2>

            <p className="text-xs text-slate-500 mt-1">
              Platform-level provider credentials, environment status and
              callbacks.
            </p>
          </div>

          <span className="text-xs text-slate-500">
            {
              productionProviders.filter(
                (config) => config.status === "active",
              ).length
            }{" "}
            production provider(s) active
          </span>
        </div>

        {providerError && (
          <div className="rounded-xl border border-red-500/20 bg-red-500/10 text-red-300 px-4 py-3 text-sm flex gap-2">
            <RiAlertLine className="shrink-0 mt-0.5" />

            <span>{providerError}</span>
          </div>
        )}

        {providersLoading ? (
          <div className="grid lg:grid-cols-2 xl:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-52 w-full" />
            ))}
          </div>
        ) : providerConfigs.length === 0 ? (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center">
            <RiSettings5Line className="mx-auto text-3xl text-slate-600" />

            <p className="text-sm text-slate-400 mt-3">
              No payment providers have been configured yet.
            </p>

            <Button
              className="mt-4"
              icon={RiAddLine}
              onClick={() =>
                setProviderModal({
                  provider: "mpesa",
                  environment: "sandbox",
                  status: "inactive",
                })
              }
            >
              Configure provider
            </Button>
          </div>
        ) : (
          <div className="grid lg:grid-cols-2 xl:grid-cols-3 gap-4">
            {providerConfigs.map((config) => (
              <ProviderCard
                key={`${config.provider}:${config.environment}`}
                config={config}
                onConfigure={setProviderModal}
                onTest={testProvider}
              />
            ))}
          </div>
        )}
      </section>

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
                Provider and tenant credentials are encrypted. The UI can
                rotate secrets but cannot retrieve them.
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

      {providerModal && (
        <ProviderConfigModal
          config={providerModal}
          onClose={() => setProviderModal(null)}
          onSaved={loadProviders}
        />
      )}
    </div>
  );
}