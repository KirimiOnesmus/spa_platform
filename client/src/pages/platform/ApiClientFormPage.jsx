import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { RiCheckLine, RiShieldCheckLine } from "react-icons/ri";
import Button from "../../components/ui/Button";
import { FormField, Input, Select } from "../../components/ui/FormField";
import { platformApi } from "../../lib/api";
import { tenantIdOf } from "../../lib/records";
import {
  BackLink,
  ClientSecretNotice,
  ErrorBox,
  PageHeader,
} from "./api/apiManagementShared";

export default function ApiClientFormPage() {
  const { clientId } = useParams();
  const editing = Boolean(clientId);
  const navigate = useNavigate();
  const [tenants, setTenants] = useState([]);
  const [scopeCatalog, setScopeCatalog] = useState([]);
  const [form, setForm] = useState({
    tenantId: "",
    name: "",
    environment: "sandbox",
    origins: "http://localhost:5174",
    scopes: [],
  });
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [created, setCreated] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const [tenantResult, scopeResult] = await Promise.all([
          platformApi.listTenants({ limit: 100 }),
          platformApi.listApiScopes(),
        ]);
        const tenantData = tenantResult?.data ?? tenantResult ?? [];
        setTenants(Array.isArray(tenantData) ? tenantData : []);
        const scopes = Array.isArray(scopeResult)
          ? scopeResult
          : (scopeResult?.data ?? []);
        setScopeCatalog(scopes);
        if (editing) {
          const c = await platformApi.getApiClient(clientId);
          const d = c.data ?? c;
          setForm({
            tenantId: d.tenantId || "",
            name: d.name || "",
            environment: d.environment || "production",
            origins: (d.allowedOrigins || []).join("\n"),
            scopes: Array.isArray(d.scopes) ? d.scopes : [],
          });
        }
      } catch (e) {
        setError(e.message || "Unable to load API client.");
      } finally {
        setLoading(false);
      }
    })();
  }, [clientId, editing]);

  function set(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function toggleScope(scope) {
    setForm((f) => ({
      ...f,
      scopes: f.scopes.includes(scope)
        ? f.scopes.filter((s) => s !== scope)
        : [...f.scopes, scope],
    }));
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
          .map((line) => {
            const trimmed = line.trim();
            if (!trimmed) return "";
            try {
              return new URL(trimmed).origin;
            } catch {
              return trimmed.replace(/\/+$/, "");
            }
          })
          .filter(Boolean),
        scopes: form.scopes,
      };
      const result = editing
        ? await platformApi.updateApiClient(clientId, body)
        : await platformApi.createApiClient(body);
      const data = result.data ?? result;
      if (!editing && (data.clientSecret || data.secret))
        setCreated({
          clientId: data.clientId,
          clientKey: data.clientKey,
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
          clientKey={created.clientKey}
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
        description="Register a trusted backend or server-to-server app. A public salon website can load the catalogue and chat widget without this form. Do not put the client secret in browser JavaScript."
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
              {tenants.map((t) => {
                const id = tenantIdOf(t);
                return (
                  <option key={id} value={id}>
                    {t.name}
                  </option>
                );
              })}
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
          hint="One origin per line. Use http://localhost:5174 with no trailing slash. The browser Origin header never includes a path."
        >
          <textarea
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900/60 border border-slate-700 text-slate-200 text-sm placeholder:text-slate-600 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 outline-none resize-none"
            rows="6"
            value={form.origins}
            onChange={(e) => set("origins", e.target.value)}
            placeholder={"http://localhost:5174\nhttps://www.example.com"}
          />
        </FormField>
        <div>
          <p className="text-sm font-medium text-slate-200">Scopes</p>
          <p className="text-xs text-slate-500 mt-1">
            Grant only the permissions this client needs. Leave empty to deny all scoped API access.
          </p>
          <div className="mt-3 grid md:grid-cols-2 gap-2">
            {scopeCatalog.map((item) => {
              const id = item.scope ?? item[0];
              const label = item.label ?? item[1];
              const description = item.description ?? item[2];
              return (
                <label
                  key={id}
                  className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-950/40 px-3 py-3 cursor-pointer hover:border-slate-700"
                >
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={form.scopes.includes(id)}
                    onChange={() => toggleScope(id)}
                  />
                  <span>
                    <code className="text-xs text-indigo-300">{id}</code>
                    <span className="block text-sm text-slate-200 mt-0.5">{label}</span>
                    {description && (
                      <span className="block text-xs text-slate-500 mt-0.5">{description}</span>
                    )}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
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
