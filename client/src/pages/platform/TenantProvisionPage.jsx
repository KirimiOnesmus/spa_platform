import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  RiArrowLeftLine,
  RiArrowRightLine,
  RiBuildingLine,
  RiCheckLine,
  RiKey2Line,
  RiMoneyDollarCircleLine,
  RiUserAddLine,
} from "react-icons/ri";
import Button from "../../components/ui/Button";
import PageHeader from "../../components/ui/PageHeader";
import {
  FormField,
  Input,
  Select,
  Textarea,
} from "../../components/ui/FormField";
import { ErrorState } from "../../components/ui/States";
import { PasswordChecklist, PasswordField } from "../../components/ui/PasswordField";
import { platformApi } from "../../lib/api";

const STEPS = ["Business", "Owner", "Branch", "Payment", "Review"];

const BRAND_PALETTES = [
  { primaryColor: "#4c1d95", secondaryColor: "#c9a227" },
  { primaryColor: "#0f766e", secondaryColor: "#f59e0b" },
  { primaryColor: "#9f1239", secondaryColor: "#fde68a" },
  { primaryColor: "#1e3a8a", secondaryColor: "#fb7185" },
  { primaryColor: "#3f6212", secondaryColor: "#eab308" },
  { primaryColor: "#7c2d12", secondaryColor: "#fdba74" },
]

function pickBrandPalette() {
  return BRAND_PALETTES[Math.floor(Math.random() * BRAND_PALETTES.length)]
}

const initial = {
  tenant: {
    name: "",
    slug: "",
    subscriptionPlan: "starter",
    websiteOrigin: "",
    status: "trial",
    defaultTimezone: "Africa/Nairobi",
    ...pickBrandPalette(),
    logoPath: "",
  },
  owner: {
    enabled: true,
    name: "",
    email: "",
    phone: "",
    password: "",
  },
  branch: {
    enabled: true,
    name: "",
    locationType: "branch",
    address: "",
    town: "",
    phone: "",
    email: "",
    timezone: "Africa/Nairobi",
    minAdvanceNoticeHours: 2,
    maxAdvanceBookingDays: 90,
    cancellationWindowHours: 24,
  },
  paymentAccount: {
    enabled: false,
    provider: "mpesa",
    accountName: "",
    credentialsText: "{}",
    credentials: {},
  },
};

function slugify(value) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function Section({ icon: Icon, title, description, children }) {
  return (
    <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-5">
      <div className="flex items-center gap-3 pb-4 border-b border-slate-800">
        <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
          <Icon className="text-indigo-400" />
        </div>

        <div>
          <h2 className="font-semibold text-white">{title}</h2>
          <p className="text-xs text-slate-500 mt-1">{description}</p>
        </div>
      </div>

      {children}
    </section>
  );
}

export default function TenantProvisionPage() {
  const navigate = useNavigate();

  const [step, setStep] = useState(0);
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [created, setCreated] = useState(null);

  const canNext = useMemo(() => {
    if (step === 0) {
      return (
        form.tenant.name.trim().length >= 2 &&
        form.tenant.slug.trim().length >= 2
      );
    }

    if (step === 1) {
      return (
        !form.owner.enabled ||
        (form.owner.name.trim().length > 0 &&
          form.owner.email.trim().length > 0 &&
          form.owner.password.length >= 12)
      );
    }

    if (step === 2) {
      return (
        !form.branch.enabled ||
        form.branch.name.trim().length >= 2
      );
    }

    if (step === 3) {
      return (
        !form.paymentAccount.enabled ||
        (form.paymentAccount.accountName.trim().length > 0 &&
          form.paymentAccount.credentialsText.trim().length > 0)
      );
    }

    return true;
  }, [form, step]);

  function setTenant(key, value) {
    setForm((prev) => ({
      ...prev,
      tenant: {
        ...prev.tenant,
        [key]: value,
      },
    }));
  }

  function setOwner(key, value) {
    setForm((prev) => ({
      ...prev,
      owner: {
        ...prev.owner,
        [key]: value,
      },
    }));
  }

  function setBranch(key, value) {
    setForm((prev) => ({
      ...prev,
      branch: {
        ...prev.branch,
        [key]: value,
      },
    }));
  }

  function setPayment(key, value) {
    setForm((prev) => ({
      ...prev,
      paymentAccount: {
        ...prev.paymentAccount,
        [key]: value,
      },
    }));
  }

  function next() {
    setError(null);

    if (step === 0 && !form.tenant.slug) {
      setTenant("slug", slugify(form.tenant.name));
    }

    if (canNext) {
      setStep((s) => Math.min(s + 1, STEPS.length - 1));
    }
  }

  async function submit() {
    setSaving(true);
    setError(null);

    try {
      let credentials = {};

      if (form.paymentAccount.enabled) {
        try {
          credentials = JSON.parse(
            form.paymentAccount.credentialsText,
          );
        } catch {
          throw new Error(
            "Payment provider credentials must be valid JSON.",
          );
        }
      }

      const payload = {
        tenant: form.tenant,

        owner: form.owner.enabled
          ? form.owner
          : { enabled: false },

        branch: form.branch.enabled
          ? form.branch
          : { enabled: false },

        paymentAccount: form.paymentAccount.enabled
          ? {
              enabled: true,
              provider: form.paymentAccount.provider,
              accountName: form.paymentAccount.accountName,
              credentials,
            }
          : {
              enabled: false,
            },
      };

      const result = await platformApi.provisionTenant(payload);

      setCreated(result?.data ?? result);
    } catch (err) {
      setError(
        err.message ?? "Failed to provision tenant",
      );
    } finally {
      setSaving(false);
    }
  }


  if (created) {
    return (
      <div className="max-w-3xl space-y-5">
        <div className="bg-slate-900 border border-emerald-500/20 rounded-2xl p-8 text-center">
          <div className="w-14 h-14 mx-auto rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
            <RiCheckLine className="text-emerald-400 text-2xl" />
          </div>

          <h1 className="page-title mt-4">
            Tenant provisioned successfully
          </h1>

          <p className="page-lede mx-auto mt-2">
            The tenant package was created atomically. No
            partial records were left behind.
          </p>

          <div className="grid sm:grid-cols-2 gap-3 text-left mt-6">
            {Object.entries({
              "Tenant ID": created.tenantId,
              "Owner ID": created.ownerId,
              "Branch ID": created.branchId,
              "Payment Account ID":
                created.paymentAccountId,
            }).map(([label, value]) => (
              <div
                key={label}
                className="bg-slate-950/50 border border-slate-800 rounded-xl p-3"
              >
                <p className="text-[10px] uppercase tracking-widest text-slate-600">
                  {label}
                </p>

                <p className="text-xs text-slate-300 mt-1 break-all">
                  {value ?? "Not created"}
                </p>
              </div>
            ))}
          </div>

          <div className="flex justify-center gap-2 mt-6">
            <Button
              variant="secondary"
              onClick={() => navigate("/platform/tenants")}
            >
              Back to tenants
            </Button>

            <Button
              onClick={() =>
                navigate(
                  `/platform/tenants/${created.tenantId}`,
                )
              }
            >
              Open tenant
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-full space-y-5">
      <Button variant="ghost" icon={RiArrowLeftLine} onClick={() => navigate(-1)}>
        Back
      </Button>
      <PageHeader
        eyebrow="Platform / Tenants"
        title="Tenant onboarding wizard"
        lede="Create the business and its optional Owner, first branch and payment infrastructure in one transaction."
      />

      <div className="grid grid-cols-5 gap-2">
        {STEPS.map((label, index) => (
          <div
            key={label}
            className={`rounded-xl border px-3 py-2 text-xs ${
              index === step
                ? "border-indigo-500/40 bg-indigo-500/10 text-indigo-300"
                : index < step
                  ? "border-emerald-500/20 bg-emerald-500/5 text-emerald-400"
                  : "border-slate-800 text-slate-600"
            }`}
          >
            <span className="font-bold">
              {index + 1}.
            </span>{" "}
            {label}
          </div>
        ))}
      </div>

      {error && <ErrorState message={error} />}

      {/* STEP 1 — BUSINESS */}
      {step === 0 && (
        <Section
          icon={RiBuildingLine}
          title="Business identity & subscription"
          description="Define the tenant that will own all business data and branches."
        >
          <div className="grid md:grid-cols-2 gap-4">
            <FormField label="Business name" required>
              <Input
                required
                value={form.tenant.name}
                onChange={(e) => {
                  const value = e.target.value;

                  setTenant("name", value);

                  if (!form.tenant.slug) {
                    setTenant("slug", slugify(value));
                  }
                }}
                placeholder="Royal Beauty Hub"
              />
            </FormField>

            <FormField
              label="Slug"
              required
              hint="Lowercase letters, numbers and hyphens only."
            >
              <Input
                required
                value={form.tenant.slug}
                onChange={(e) =>
                  setTenant(
                    "slug",
                    slugify(e.target.value),
                  )
                }
                placeholder="royal-beauty-hub"
              />
            </FormField>

            <FormField
              label="Subscription plan"
              required
            >
              <Select
                value={form.tenant.subscriptionPlan}
                onChange={(e) =>
                  setTenant(
                    "subscriptionPlan",
                    e.target.value,
                  )
                }
              >
                <option value="starter">
                  Starter — WhatsApp inbox, no AI assistant
                </option>
                <option value="professional">
                  Professional — AI assistant included
                </option>
                <option value="enterprise">
                  Enterprise — AI assistant included
                </option>
              </Select>
            </FormField>

            <FormField label="Initial status">
              <Select
                value={form.tenant.status}
                onChange={(e) =>
                  setTenant(
                    "status",
                    e.target.value,
                  )
                }
              >
                <option value="trial">Trial</option>
                <option value="active">Active</option>
              </Select>
            </FormField>

            <FormField
              label="Website origin"
              hint="Optional. Enter the exact frontend origin, such as https://royal-beauty-hub.netlify.app, to allow its website catalogue and chat requests."
            >
              <Input
                type="url"
                value={form.tenant.websiteOrigin}
                onChange={(e) => setTenant("websiteOrigin", e.target.value)}
                placeholder="https://your-site.netlify.app"
              />
            </FormField>

            <FormField label="Default timezone">
              <Input
                value={form.tenant.defaultTimezone}
                onChange={(e) =>
                  setTenant(
                    "defaultTimezone",
                    e.target.value,
                  )
                }
              />
            </FormField>

            <FormField label="Logo path / URL">
              <Input
                value={form.tenant.logoPath}
                onChange={(e) =>
                  setTenant(
                    "logoPath",
                    e.target.value,
                  )
                }
              />
            </FormField>

            <FormField label="Primary color" hint="Used on staff ID cards. Pick colours unique to this salon.">
              <Input
                type="color"
                value={form.tenant.primaryColor}
                onChange={(e) =>
                  setTenant(
                    "primaryColor",
                    e.target.value,
                  )
                }
                className="h-11 p-1"
              />
            </FormField>

            <FormField label="Secondary color">
              <Input
                type="color"
                value={form.tenant.secondaryColor}
                onChange={(e) =>
                  setTenant(
                    "secondaryColor",
                    e.target.value,
                  )
                }
                className="h-11 p-1"
              />
            </FormField>
          </div>
        </Section>
      )}

      {/* STEP 2 — OWNER */}
      {step === 1 && (
        <Section
          icon={RiUserAddLine}
          title="Owner account"
          description="Optionally create the first Owner. Owners control the entire tenant, not the platform."
        >
          <label className="flex items-center gap-3 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={form.owner.enabled}
              onChange={(e) =>
                setOwner(
                  "enabled",
                  e.target.checked,
                )
              }
            />
            Create Owner account now
          </label>

          {form.owner.enabled && (
            <div className="grid md:grid-cols-2 gap-4 mt-4">
              <FormField label="Owner name" required>
                <Input
                  value={form.owner.name}
                  onChange={(e) =>
                    setOwner(
                      "name",
                      e.target.value,
                    )
                  }
                />
              </FormField>

              <FormField
                label="Owner email"
                required
              >
                <Input
                  type="email"
                  value={form.owner.email}
                  onChange={(e) =>
                    setOwner(
                      "email",
                      e.target.value,
                    )
                  }
                />
              </FormField>

              <FormField label="Phone">
                <Input
                  value={form.owner.phone}
                  onChange={(e) =>
                    setOwner(
                      "phone",
                      e.target.value,
                    )
                  }
                />
              </FormField>

              <FormField
                label="Initial password"
                required
              >
                <PasswordField
                  value={form.owner.password}
                  onChange={(e) =>
                    setOwner(
                      "password",
                      e.target.value,
                    )
                  }
                  autoComplete="new-password"
                />
                <PasswordChecklist password={form.owner.password} />
              </FormField>
            </div>
          )}
        </Section>
      )}

      {/* STEP 3 — BRANCH */}
      {step === 2 && (
        <Section
          icon={RiBuildingLine}
          title="Initial branch"
          description="Optionally create the first operating location. A tenant can add more branches later."
        >
          <label className="flex items-center gap-3 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={form.branch.enabled}
              onChange={(e) =>
                setBranch(
                  "enabled",
                  e.target.checked,
                )
              }
            />
            Create initial branch now
          </label>

          {form.branch.enabled && (
            <div className="grid md:grid-cols-2 gap-4 mt-4">
              <FormField label="Branch name" required>
                <Input
                  value={form.branch.name}
                  onChange={(e) =>
                    setBranch(
                      "name",
                      e.target.value,
                    )
                  }
                  placeholder="Nairobi"
                />
              </FormField>

              <FormField label="Location type">
                <Select
                  value={form.branch.locationType}
                  onChange={(e) =>
                    setBranch(
                      "locationType",
                      e.target.value,
                    )
                  }
                >
                  <option value="main">
                    Main branch
                  </option>
                  <option value="branch">
                    Branch
                  </option>
                  <option value="warehouse">
                    Warehouse
                  </option>
                </Select>
              </FormField>

              <FormField label="Town">
                <Input
                  value={form.branch.town}
                  onChange={(e) =>
                    setBranch(
                      "town",
                      e.target.value,
                    )
                  }
                  placeholder="Nairobi"
                />
              </FormField>

              <FormField label="Address">
                <Input
                  value={form.branch.address}
                  onChange={(e) =>
                    setBranch(
                      "address",
                      e.target.value,
                    )
                  }
                />
              </FormField>

              <FormField label="Phone">
                <Input
                  value={form.branch.phone}
                  onChange={(e) =>
                    setBranch(
                      "phone",
                      e.target.value,
                    )
                  }
                />
              </FormField>

              <FormField label="Email">
                <Input
                  type="email"
                  value={form.branch.email}
                  onChange={(e) =>
                    setBranch(
                      "email",
                      e.target.value,
                    )
                  }
                />
              </FormField>

              <FormField label="Timezone">
                <Input
                  value={form.branch.timezone}
                  onChange={(e) =>
                    setBranch(
                      "timezone",
                      e.target.value,
                    )
                  }
                />
              </FormField>

              <FormField label="Advance notice (hours)">
                <Input
                  type="number"
                  min="0"
                  max="72"
                  value={
                    form.branch
                      .minAdvanceNoticeHours
                  }
                  onChange={(e) =>
                    setBranch(
                      "minAdvanceNoticeHours",
                      Number(e.target.value),
                    )
                  }
                />
              </FormField>

              <FormField label="Booking horizon (days)">
                <Input
                  type="number"
                  min="1"
                  max="365"
                  value={
                    form.branch
                      .maxAdvanceBookingDays
                  }
                  onChange={(e) =>
                    setBranch(
                      "maxAdvanceBookingDays",
                      Number(e.target.value),
                    )
                  }
                />
              </FormField>

              <FormField label="Cancellation window (hours)">
                <Input
                  type="number"
                  min="0"
                  max="168"
                  value={
                    form.branch
                      .cancellationWindowHours
                  }
                  onChange={(e) =>
                    setBranch(
                      "cancellationWindowHours",
                      Number(e.target.value),
                    )
                  }
                />
              </FormField>
            </div>
          )}
        </Section>
      )}

      {/* STEP 4 — PAYMENT */}
      {step === 3 && (
        <Section
          icon={RiMoneyDollarCircleLine}
          title="Payment infrastructure"
          description="System Admin configures tenant payment accounts. Secrets are encrypted and never returned to the frontend."
        >
          <label className="flex items-center gap-3 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={
                form.paymentAccount.enabled
              }
              onChange={(e) =>
                setPayment(
                  "enabled",
                  e.target.checked,
                )
              }
            />
            Configure a payment account now
          </label>

          {form.paymentAccount.enabled && (
            <div className="grid md:grid-cols-2 gap-4 mt-4">
              <FormField label="Provider" required>
                <Select
                  value={
                    form.paymentAccount.provider
                  }
                  onChange={(e) =>
                    setPayment(
                      "provider",
                      e.target.value,
                    )
                  }
                >
                  <option value="mpesa">
                    M-Pesa
                  </option>
                  <option value="kcb">
                    KCB
                  </option>
                  <option value="equity">
                    Equity
                  </option>
                  <option value="im_bank">
                    I&M Bank
                  </option>
                  <option value="cash">
                    Cash
                  </option>
                </Select>
              </FormField>

              <FormField
                label="Account name"
                required
              >
                <Input
                  value={
                    form.paymentAccount.accountName
                  }
                  onChange={(e) =>
                    setPayment(
                      "accountName",
                      e.target.value,
                    )
                  }
                  placeholder="Royal Beauty M-Pesa"
                />
              </FormField>

              <div className="md:col-span-2">
                <FormField
                  label="Provider credentials (JSON)"
                  required
                  hint="The backend encrypts this object before storing it. Never paste credentials into logs or support tickets."
                >
                  <Textarea
                    rows={8}
                    value={
                      form.paymentAccount
                        .credentialsText
                    }
                    onChange={(e) =>
                      setPayment(
                        "credentialsText",
                        e.target.value,
                      )
                    }
                    spellCheck="false"
                  />
                </FormField>
              </div>
            </div>
          )}
        </Section>
      )}

      {/* STEP 5 — REVIEW */}
      {step === 4 && (
        <Section
          icon={RiKey2Line}
          title="Review & provision"
          description="Confirm the package before committing all records as one atomic transaction."
        >
          <div className="grid md:grid-cols-2 gap-4 text-sm">
            <div className="bg-slate-950/50 border border-slate-800 rounded-xl p-4">
              <p className="text-xs uppercase tracking-widest text-slate-600">
                Business
              </p>

              <p className="text-slate-200 mt-2">
                {form.tenant.name}
              </p>

              <p className="text-xs text-slate-500">
                /{form.tenant.slug} ·{" "}
                {form.tenant.subscriptionPlan} ·{" "}
                {form.tenant.status}
              </p>
            </div>

            <div className="bg-slate-950/50 border border-slate-800 rounded-xl p-4">
              <p className="text-xs uppercase tracking-widest text-slate-600">
                Owner
              </p>

              <p className="text-slate-200 mt-2">
                {form.owner.enabled
                  ? form.owner.name
                  : "Not created"}
              </p>

              <p className="text-xs text-slate-500">
                {form.owner.enabled
                  ? form.owner.email
                  : "No Owner account"}
              </p>
            </div>

            <div className="bg-slate-950/50 border border-slate-800 rounded-xl p-4">
              <p className="text-xs uppercase tracking-widest text-slate-600">
                Initial branch
              </p>

              <p className="text-slate-200 mt-2">
                {form.branch.enabled
                  ? form.branch.name
                  : "Not created"}
              </p>

              <p className="text-xs text-slate-500">
                {form.branch.enabled
                  ? form.branch.locationType
                  : "No branch"}
              </p>
            </div>

            <div className="bg-slate-950/50 border border-slate-800 rounded-xl p-4">
              <p className="text-xs uppercase tracking-widest text-slate-600">
                Payment
              </p>

              <p className="text-slate-200 mt-2">
                {form.paymentAccount.enabled
                  ? form.paymentAccount.accountName
                  : "Not configured"}
              </p>

              <p className="text-xs text-slate-500">
                {form.paymentAccount.enabled
                  ? form.paymentAccount.provider
                  : "No payment account"}
              </p>
            </div>
          </div>

          <div className="mt-4 p-4 rounded-xl border border-amber-500/20 bg-amber-500/5 text-xs text-amber-300">
            Provisioning is atomic: if any requested
            component fails, the tenant, Owner, branch
            and payment account are rolled back together.
          </div>
        </Section>
      )}


      <div className="flex items-center justify-between">
        <Button
          type="button"
          variant="secondary"
          disabled={step === 0 || saving}
          onClick={() =>
            setStep((s) => Math.max(s - 1, 0))
          }
        >
          Back
        </Button>

        {step < STEPS.length - 1 ? (
          <Button
            type="button"
            icon={RiArrowRightLine}
            disabled={!canNext || saving}
            onClick={next}
          >
            Continue
          </Button>
        ) : (
          <Button
            type="button"
            icon={RiCheckLine}
            loading={saving}
            disabled={saving}
            onClick={submit}
          >
            Provision tenant
          </Button>
        )}
      </div>
    </div>
  );
}
