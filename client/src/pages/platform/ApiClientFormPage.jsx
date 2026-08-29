import { useEffect, useState } from "react";
import Skeleton from "../../components/ui/Skeleton";
import { useNavigate, useParams } from "react-router-dom";
import { RiCheckLine, RiShieldCheckLine } from "react-icons/ri";
import Button from "../../components/ui/Button";
import { FormField, Input, Select } from "../../components/ui/FormField";
import { platformApi } from "../../lib/api";
import {
  BackLink,
  ClientSecretNotice,
  ErrorBox,
  PageHeader,
} from "./api/apiManagementShared";

export default function ApiClientFormPage() {
  const [pageLoading, setPageLoading] = useState(true);
    const { clientId } = useParams();
  const editing = Boolean(clientId);
  const navigate = useNavigate();
  const [tenants, setTenants] = useState([]);
  const [form, setForm] = useState({
    tenantId: "",
    name: "",
    environment: "production",
    origins: "",
  });
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(editing);
  const [error, setError] = useState(null);
  const [created, setCreated] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setPageLoading(false), 400);
    return () => clearTimeout(t);
  }, []);

    useEffect(() => {
    (async () => {
      try {
        const t = await platformApi.listTenants({ limit: 100 });
        setTenants(t.data ?? t ?? []);
        if (editing) {
          const c = await platformApi.getApiClient(clientId);
          const d = c.data ?? c;
          setForm({
            tenantId: d.tenantId || "",
            name: d.name || "",
            environment: d.environment || "production",
            origins: (d.allowedOrigins || []).join("\n"),
          });
        }
      } catch (e) {
        setError(e.message || "Unable to load API client.");
      } finally {
        setLoading(false);
      }
    })();
  }, [clientId, editing]);

  if (pageLoading)
    return (
      <div className="p-6 space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );




  function set(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
  }
  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const body = {
        tenantId: form.tenantId,
        name: form.name.trim(),
        environment: form.environment,
        allowedOrigins: form.origins
          .split("\n")
          .map((x) => x.trim())
          .filter(Boolean),
      };
      const result = editing
        ? await platformApi.updateApiClient(clientId, body)
        : await platformApi.createApiClient(body);
      const data = result.data ?? result;
      if (!editing && (data.clientSecret || data.secret))
        setCreated({
          clientId: data.clientId,
          secret: data.clientSecret || data.secret,
        });
      else navigate(`/platform/api-clients/${clientId || data.clientId}`);
    } catch (e) {
      setError(e.message || "Unable to save API client.");
    } finally {
      setSaving(false);
    }
  }

  if (loading)
    return <div className="text-sm text-slate-500">Loading API client…</div>;
  if (created)
    return (
      <div className="max-w-2xl space-y-6">
        <BackLink />
        <PageHeader
          title="API client created"
          description="Copy the secret now. It will not be displayed again."
        />
        <ClientSecretNotice
          clientId={created.clientId}
          secret={created.secret}
        />
        <Button
          icon={RiCheckLine}
          onClick={() => navigate(`/platform/api-clients/${created.clientId}`)}
        >
          Done
        </Button>
      </div>
    );

  return (
    <div className="max-w-full space-y-6">
      <BackLink />
      <PageHeader
        title={editing ? "Edit API client" : "Create API client"}
        description="Register a frontend or application that needs authenticated access to the platform API."
      />
      <ErrorBox error={error} />
      <form
        onSubmit={submit}
        className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6"
      >
        <div className="grid md:grid-cols-2 gap-4">
          <FormField label="Tenant" required>
            <Select
              value={form.tenantId}
              disabled={editing}
              onChange={(e) => set("tenantId", e.target.value)}
            >
              <option value="">Select tenant</option>
              {tenants.map((t) => (
                <option key={t.tenantId} value={t.tenantId}>
                  {t.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Client name" required>
            <Input
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder="Production Website"
            />
          </FormField>
          <FormField label="Environment">
            <Select
              value={form.environment}
              onChange={(e) => set("environment", e.target.value)}
            >
              <option value="production">Production</option>
              <option value="sandbox">Sandbox</option>
            </Select>
          </FormField>
        </div>
        <FormField
          label="Allowed origins"
          hint="One origin per line. Use exact origins; do not include paths."
        >
          <textarea
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900/60 border border-slate-700 text-slate-200 text-sm placeholder:text-slate-600 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 outline-none resize-none"
            rows="6"
            value={form.origins}
            onChange={(e) => set("origins", e.target.value)}
            placeholder={"https://example.com\nhttps://www.example.com"}
          />
        </FormField>
        <div className="rounded-xl border border-slate-800 bg-slate-950/40 px-4 py-3 text-xs text-slate-500 flex gap-2">
          <RiShieldCheckLine className="text-emerald-400 shrink-0" /> Client
          secrets are generated by the backend and are never stored in the
          browser.
        </div>
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => navigate("/platform/api-clients")}
          >
            Cancel
          </Button>
          <Button type="submit" loading={saving} icon={RiCheckLine}>
            {editing ? "Save changes" : "Create client"}
          </Button>
        </div>
      </form>
    </div>
  );
}
