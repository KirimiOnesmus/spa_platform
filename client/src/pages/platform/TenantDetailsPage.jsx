import { useEffect, useState, useCallback } from "react";
import Skeleton from "../../components/ui/Skeleton";
import { useNavigate, useParams } from "react-router-dom";
import {
  RiArrowLeftLine,
  RiEditLine,
  RiBuildingLine,
  RiTeamLine,
  RiMapPinLine,
  RiMoneyDollarCircleLine,
  RiCalendarCheckLine,
  RiPauseCircleLine,
  RiCheckboxCircleLine,
  RiCloseCircleLine,
  RiRefreshLine,
  RiFileList3Line,
  RiKey2Line,
  RiQrScanLine,
  RiMailLine,
  RiWhatsappLine,
} from "react-icons/ri";
import Button from "../../components/ui/Button";
import StatusBadge from "../../components/ui/StatusBadge";
import { FormField, Input } from "../../components/ui/FormField";
import { ErrorState, LoadingState } from "../../components/ui/States";
import { ApiError, platformApi } from "../../lib/api";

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

function fmtMoney(value) {
  return `KES ${Number(value ?? 0).toLocaleString("en-KE", {
    maximumFractionDigits: 2,
  })}`;
}

function Card({ children, className = "" }) {
  return (
    <div
      className={`bg-slate-900 border border-slate-800 rounded-2xl ${className}`}
    >
      {children}
    </div>
  );
}

function TenantCommunications({ tenantId, tenantName }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(null);
  const [emailBusy, setEmailBusy] = useState(false);
  const [whatsappBusy, setWhatsappBusy] = useState(false);
  const [email, setEmail] = useState({
    host: "",
    port: 587,
    secure: false,
    user: "",
    password: "",
    fromName: tenantName || "",
    fromEmail: "",
    configured: false,
  });
  const [whatsapp, setWhatsapp] = useState({
    phoneNumberId: "",
    accessToken: "",
    appSecret: "",
    wabaId: "",
    displayNumber: "",
    enabled: true,
    configured: false,
    webhookUrl: "/api/v1/webhooks/whatsapp",
    verifyTokenConfigured: false,
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await platformApi.getTenantCommunications(tenantId);
      const mail = data.email || {};
      const wa = data.whatsapp || {};
      setEmail((prev) => ({
        ...prev,
        host: mail.host || "",
        port: mail.port ?? 587,
        secure: Boolean(mail.secure),
        user: mail.user || "",
        password: "",
        fromName: mail.fromName || tenantName || "",
        fromEmail: mail.fromEmail || "",
        configured: Boolean(mail.configured),
      }));
      setWhatsapp((prev) => ({
        ...prev,
        phoneNumberId: wa.phoneNumberId || "",
        accessToken: "",
        appSecret: "",
        wabaId: wa.wabaId || "",
        displayNumber: wa.displayNumber || "",
        enabled: wa.configured ? Boolean(wa.enabled) : true,
        configured: Boolean(wa.configured),
        webhookUrl: wa.webhookUrl || "/api/v1/webhooks/whatsapp",
        verifyTokenConfigured: Boolean(wa.verifyTokenConfigured),
      }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load communication settings");
    } finally {
      setLoading(false);
    }
  }, [tenantId, tenantName]);

  useEffect(() => {
    load();
  }, [load]);

  async function saveEmail(event) {
    event.preventDefault();
    setEmailBusy(true);
    setError(null);
    setSaved(null);
    try {
      await platformApi.saveTenantEmail(tenantId, {
        host: email.host,
        port: Number(email.port) || 587,
        secure: email.secure,
        user: email.user,
        password: email.password || undefined,
        fromName: email.fromName,
        fromEmail: email.fromEmail,
      });
      setEmail((prev) => ({ ...prev, password: "", configured: true }));
      setSaved("Tenant email (SMTP) saved. Customer and staff mail will send from this address.");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save email settings");
    } finally {
      setEmailBusy(false);
    }
  }

  async function saveWhatsapp(event) {
    event.preventDefault();
    setWhatsappBusy(true);
    setError(null);
    setSaved(null);
    try {
      await platformApi.saveTenantWhatsapp(tenantId, {
        phoneNumberId: whatsapp.phoneNumberId,
        accessToken: whatsapp.accessToken || undefined,
        appSecret: whatsapp.appSecret || undefined,
        wabaId: whatsapp.wabaId || undefined,
        displayNumber: whatsapp.displayNumber || undefined,
        enabled: whatsapp.enabled,
      });
      setWhatsapp((prev) => ({ ...prev, accessToken: "", appSecret: "", configured: true }));
      setSaved("Tenant WhatsApp saved. Inbound messages route to this shop by phone number ID.");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save WhatsApp settings");
    } finally {
      setWhatsappBusy(false);
    }
  }

  if (loading) {
    return (
      <Card className="p-5">
        <LoadingState label="Loading communication settings…" />
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      <div>
        <h2 className="font-semibold text-white">Tenant communications</h2>
        <p className="text-xs text-slate-500 mt-1">
          Each shop uses its own domain mailbox and WhatsApp number. Owners cannot change these credentials.
        </p>
      </div>
      {error && <ErrorState message={error} />}
      {saved && <p className="text-sm text-emerald-400">{saved}</p>}
      <div className="grid xl:grid-cols-2 gap-5">
        <Card className="p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <RiMailLine className="text-indigo-400" />
              <h3 className="font-semibold text-white">Domain email (SMTP)</h3>
            </div>
            <StatusBadge status={email.configured ? "active" : "inactive"} />
          </div>
          <form className="space-y-4" onSubmit={saveEmail}>
            <FormField label="From name" required hint="Shown as the sender, for example Royal Beauty Hub.">
              <Input
                value={email.fromName}
                onChange={(e) => setEmail({ ...email, fromName: e.target.value })}
                required
              />
            </FormField>
            <FormField label="From email" required hint="The shop mailbox, for example bookings@thesalon.com.">
              <Input
                type="email"
                value={email.fromEmail}
                onChange={(e) => setEmail({ ...email, fromEmail: e.target.value })}
                required
              />
            </FormField>
            <FormField label="SMTP host" required>
              <Input
                value={email.host}
                onChange={(e) => setEmail({ ...email, host: e.target.value })}
                placeholder="smtp.zoho.com"
                required
              />
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Port">
                <Input
                  type="number"
                  value={email.port}
                  onChange={(e) => setEmail({ ...email, port: e.target.value })}
                />
              </FormField>
              <FormField label="SMTP username" required>
                <Input
                  value={email.user}
                  onChange={(e) => setEmail({ ...email, user: e.target.value })}
                  required
                />
              </FormField>
            </div>
            <label className="flex items-center gap-3 text-sm text-slate-200">
              <input
                type="checkbox"
                checked={email.secure}
                onChange={(e) => setEmail({ ...email, secure: e.target.checked })}
              />
              Use TLS (port 465)
            </label>
            <FormField
              label="SMTP password"
              required={!email.configured}
              hint={email.configured ? "Stored encrypted. Leave blank to keep the current password." : "App password for this mailbox."}
            >
              <Input
                type="password"
                value={email.password}
                onChange={(e) => setEmail({ ...email, password: e.target.value })}
                required={!email.configured}
                autoComplete="new-password"
              />
            </FormField>
            <div className="flex justify-end">
              <Button type="submit" loading={emailBusy}>Save email</Button>
            </div>
          </form>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <RiWhatsappLine className="text-indigo-400" />
              <h3 className="font-semibold text-white">WhatsApp Cloud API</h3>
            </div>
            <StatusBadge status={whatsapp.configured ? "active" : "inactive"} />
          </div>
          <p className="text-xs text-slate-500 mb-4">
            Webhook URL for Meta: <span className="text-slate-300 break-all">{whatsapp.webhookUrl}</span>
            {whatsapp.verifyTokenConfigured
              ? " Use the platform META_WHATSAPP_VERIFY_TOKEN in that Meta app."
              : " Set META_WHATSAPP_VERIFY_TOKEN on the API before Meta can verify the webhook."}
          </p>
          <form className="space-y-4" onSubmit={saveWhatsapp}>
            <label className="flex items-center gap-3 text-sm text-slate-200">
              <input
                type="checkbox"
                checked={whatsapp.enabled}
                onChange={(e) => setWhatsapp({ ...whatsapp, enabled: e.target.checked })}
              />
              Enable WhatsApp for this tenant
            </label>
            <FormField label="Phone number ID" required>
              <Input
                value={whatsapp.phoneNumberId}
                onChange={(e) => setWhatsapp({ ...whatsapp, phoneNumberId: e.target.value })}
                required
              />
            </FormField>
            <FormField
              label="Access token"
              required={!whatsapp.configured}
              hint={whatsapp.configured ? "Stored encrypted. Leave blank to keep the current token." : "Permanent token from the shop WABA."}
            >
              <Input
                type="password"
                value={whatsapp.accessToken}
                onChange={(e) => setWhatsapp({ ...whatsapp, accessToken: e.target.value })}
                required={!whatsapp.configured}
                autoComplete="new-password"
              />
            </FormField>
            <FormField label="App secret" hint="Used to verify inbound webhook signatures.">
              <Input
                type="password"
                value={whatsapp.appSecret}
                onChange={(e) => setWhatsapp({ ...whatsapp, appSecret: e.target.value })}
                autoComplete="new-password"
              />
            </FormField>
            <FormField label="WABA ID">
              <Input
                value={whatsapp.wabaId}
                onChange={(e) => setWhatsapp({ ...whatsapp, wabaId: e.target.value })}
              />
            </FormField>
            <FormField label="Display number">
              <Input
                value={whatsapp.displayNumber}
                onChange={(e) => setWhatsapp({ ...whatsapp, displayNumber: e.target.value })}
                placeholder="07xx"
              />
            </FormField>
            <div className="flex justify-end">
              <Button type="submit" loading={whatsappBusy}>Save WhatsApp</Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}

export default function TenantDetailsPage() {
  const { tenantId } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [statusSaving, setStatusSaving] = useState(false);


  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const result = await platformApi.getTenant(tenantId);
      setData(result);
    } catch (err) {
      setError(err.message ?? "Failed to load tenant");
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    load();
  }, [load]);

  async function changeStatus(status) {
    if (status === "closed") {
      const confirmed = window.confirm(
        "Close this tenant? Owners and staff will be blocked from signing in until the tenant is activated again.",
      );
      if (!confirmed) return;
    }

    const reason = window.prompt(
      `Reason for changing tenant status to ${status}:`,
      "",
    );

    if (reason === null) return;

    setStatusSaving(true);
    setError(null);

    try {
      await platformApi.updateTenantStatus(tenantId, {
        status,
        reason: reason || undefined,
      });

      await load();
    } catch (err) {
      setError(err.message ?? "Failed to update tenant status");
    } finally {
      setStatusSaving(false);
    }
  }


  if (loading && !data) {
    return (
      <div className="p-6 space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (loading && !data) {
    return <LoadingState label="Loading tenant package…" />;
  }

  if (error && !data) {
    return <ErrorState message={error} />;
  }

  if (!data) {
    return null;
  }

  const tenant = data.tenant ?? data;
  const metrics = data.metrics ?? {};
  const owner = data.owner;
  const branches = data.branches ?? [];
  const users = data.users ?? [];
  const paymentAccounts = data.paymentAccounts ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate("/platform/tenants")}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-200 hover:bg-slate-800"
          >
            <RiArrowLeftLine />
          </button>

          <div className="w-11 h-11 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
            <RiBuildingLine className="text-indigo-400 text-lg" />
          </div>

          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-bold text-white">
                {tenant.name}
              </h1>

              <StatusBadge status={tenant.status} />
            </div>

            <p className="text-sm text-slate-500 mt-0.5">
              /{tenant.slug} · {tenant.subscription_plan ?? "No plan"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            icon={RiEditLine}
            onClick={() =>
              navigate(`/platform/tenants/${tenantId}/edit`)
            }
          >
            Edit tenant
          </Button>

          {tenant.status === "active" || tenant.status === "trial" ? (
            <Button
              variant="secondary"
              icon={RiPauseCircleLine}
              loading={statusSaving}
              onClick={() => changeStatus("suspended")}
            >
              Suspend
            </Button>
          ) : tenant.status === "suspended" || tenant.status === "closed" ? (
            <Button
              icon={RiCheckboxCircleLine}
              loading={statusSaving}
              onClick={() => changeStatus("active")}
            >
              Activate
            </Button>
          ) : null}
          {tenant.status !== "closed" && (
            <Button
              variant="danger"
              icon={RiCloseCircleLine}
              loading={statusSaving}
              onClick={() => changeStatus("closed")}
            >
              Close tenant
            </Button>
          )}
        </div>
      </div>

      {error && <ErrorState message={error} />}

      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          icon={RiQrScanLine}
          onClick={() => navigate(`/platform/tenants/${tenantId}/scanners`)}
        >
          Scanners
        </Button>
        <Button
          variant="secondary"
          icon={RiTeamLine}
          onClick={() => navigate(`/platform/users?tenantId=${tenantId}`)}
        >
          Users
        </Button>
        <Button
          variant="secondary"
          icon={RiFileList3Line}
          onClick={() => navigate(`/platform/audit-logs?tenantId=${tenantId}`)}
        >
          Audit logs
        </Button>
        <Button
          variant="secondary"
          icon={RiKey2Line}
          onClick={() => navigate(`/platform/api-clients/activity?tenantId=${tenantId}`)}
        >
          API activity
        </Button>
        <Button
          variant="secondary"
          icon={RiMoneyDollarCircleLine}
          onClick={() => navigate(`/platform/payments?tenantId=${tenantId}`)}
        >
          Payments
        </Button>
      </div>


      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          [
            RiBuildingLine,
            "Branches",
            metrics.branch_count ?? branches.length,
          ],
          [
            RiBuildingLine,
            "Active branches",
            metrics.active_branch_count ?? "—",
          ],
          [RiTeamLine, "Users", metrics.user_count ?? users.length],
          [
            RiCalendarCheckLine,
            "Appointments",
            metrics.appointment_count ?? "—",
          ],
          [
            RiMoneyDollarCircleLine,
            "Confirmed revenue",
            fmtMoney(metrics.total_revenue),
          ],
        ].map(([Icon, label, value]) => (
          <Card key={label} className="p-4">
            <Icon className="text-indigo-400 mb-3" />

            <p className="text-xs text-slate-500">{label}</p>

            <p className="text-lg font-bold text-white mt-1">{value}</p>
          </Card>
        ))}
      </div>

      <TenantCommunications tenantId={tenantId} tenantName={tenant.name} />

      <div className="grid xl:grid-cols-3 gap-5">
        <Card className="p-5 xl:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-semibold text-white">
                Tenant configuration
              </h2>

              <p className="text-xs text-slate-500 mt-1">
                The complete editable tenant record.
              </p>
            </div>

            <Button
              variant="ghost"
              size="sm"
              icon={RiEditLine}
              onClick={() =>
                navigate(`/platform/tenants/${tenantId}/edit`)
              }
            >
              Edit
            </Button>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {[
              ["Tenant ID", tenant.tenant_id],
              ["Business name", tenant.name],
              ["Slug", tenant.slug],
              ["Plan", tenant.subscription_plan ?? "—"],
              ["Status", tenant.status],
              ["Timezone", tenant.default_timezone],
              ["Primary color", tenant.primary_color ?? "—"],
              ["Secondary color", tenant.secondary_color ?? "—"],
              ["Created", fmtDate(tenant.created_at)],
              ["Last updated", fmtDate(tenant.updated_at)],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-xl bg-slate-950/40 border border-slate-800 p-3"
              >
                <p className="text-[11px] uppercase tracking-widest text-slate-600">
                  {label}
                </p>

                <p className="text-sm text-slate-300 mt-1 break-all">
                  {value}
                </p>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="font-semibold text-white">Tenant owner</h2>

          {owner ? (
            <div className="mt-4 space-y-3">
              <div className="w-11 h-11 rounded-full bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-300 font-bold">
                {owner.name?.[0] ?? "?"}
              </div>

              <div>
                <p className="font-semibold text-white">{owner.name}</p>
                <p className="text-sm text-slate-500">{owner.email}</p>
              </div>

              <div className="pt-3 border-t border-slate-800 space-y-2 text-sm">
                <p className="text-slate-400">
                  {owner.phone ?? "No phone number"}
                </p>

                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Status</span>
                  <StatusBadge status={owner.status} />
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-600">MFA</span>

                  <span className="text-slate-300">
                    {owner.totpEnabled ? "Enabled" : "Not enabled"}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500 mt-4">
              No Owner account has been created for this tenant.
            </p>
          )}
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800">
          <h2 className="font-semibold text-white">
            Payment infrastructure
          </h2>

          <p className="text-xs text-slate-500 mt-1">
            Provider/account metadata only. Credentials and secrets are never
            exposed here.
          </p>
        </div>

        {paymentAccounts.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">
            No payment accounts configured.
          </p>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 divide-y md:divide-y-0 divide-slate-800">
            {paymentAccounts.map((account) => (
              <div
                key={account.account_id}
                className="p-5 border-slate-800 md:border-r last:border-r-0"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs uppercase tracking-widest text-indigo-400">
                    {account.provider}
                  </span>

                  <StatusBadge
                    status={
                      account.is_active ? "active" : "inactive"
                    }
                  />
                </div>

                <p className="font-medium text-slate-200 mt-3">
                  {account.account_name}
                </p>

                <p className="text-xs text-slate-600 mt-1">
                  Configured {fmtDate(account.created_at)}
                </p>
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="grid xl:grid-cols-2 gap-5">
        <Card className="overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-white">Branches</h2>

              <p className="text-xs text-slate-500 mt-1">
                All physical locations belonging to this tenant.
              </p>
            </div>

            <span className="text-xs text-slate-500">
              {branches.length}
            </span>
          </div>

          {branches.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">
              No branches yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-800">
              {branches.map((branch) => (
                <div
                  key={branch.branch_id}
                  className="px-5 py-4 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-200">
                      {branch.name}
                    </p>

                    <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                      <RiMapPinLine />
                      {branch.address ?? branch.location_type}
                    </p>
                  </div>

                  <StatusBadge
                    status={
                      branch.is_active ? "active" : "inactive"
                    }
                  />
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-white">Users</h2>

              <p className="text-xs text-slate-500 mt-1">
                Accounts currently belonging to this tenant.
              </p>
            </div>

            <span className="text-xs text-slate-500">
              {users.length}
            </span>
          </div>

          {users.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">
              No users yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-800">
              {users.map((user) => (
                <div
                  key={user.user_id}
                  className="px-5 py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-200 truncate">
                      {user.name}
                    </p>

                    <p className="text-xs text-slate-500 truncate">
                      {user.email}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] uppercase tracking-widest text-slate-500">
                      {(user.role ?? "").replace("_", " ")}
                    </span>

                    <StatusBadge status={user.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="flex justify-end">
        <Button
          variant="ghost"
          icon={RiRefreshLine}
          onClick={load}
          loading={loading}
        >
          Refresh tenant package
        </Button>
      </div>
    </div>
  );
}