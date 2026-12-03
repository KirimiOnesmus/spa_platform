import { useEffect, useState } from "react";
import Skeleton from "../../components/ui/Skeleton";
import { useNavigate, useParams } from "react-router-dom";
import {
  RiArrowLeftLine,
  RiBuildingLine,
  RiSaveLine,
  RiUserLine,
  RiMapPinLine,
  RiMoneyDollarCircleLine,
} from "react-icons/ri";
import Button from "../../components/ui/Button";
import PageHeader from "../../components/ui/PageHeader";
import {
  FormField,
  Input,
  Select,
  Textarea,
} from "../../components/ui/FormField";
import { ErrorState, LoadingState } from "../../components/ui/States";
import { PasswordField } from "../../components/ui/PasswordField";
import { platformApi } from "../../lib/api";

const EMPTY = {
  name: "",
  slug: "",
  subscriptionPlan: "starter",
  defaultTimezone: "Africa/Nairobi",
  primaryColor: "",
  secondaryColor: "",
  logoPath: "",
  websiteOrigin: "",
  owner: null,
  branches: [],
  paymentAccounts: [],
};

function toForm(data) {
  const tenant = data?.tenant ?? data ?? {};

  const owner = data?.owner
    ? {
        ...data.owner,
        userId: data.owner.userId ?? data.owner.id ?? "",
        password: "",
      }
    : null;

  return {
    name: tenant.name ?? "",
    slug: tenant.slug ?? "",
    subscriptionPlan: tenant.subscription_plan ?? "starter",
    defaultTimezone:
      tenant.default_timezone ?? "Africa/Nairobi",
    primaryColor: tenant.primary_color ?? "",
    secondaryColor: tenant.secondary_color ?? "",
    logoPath: tenant.logo_path ?? "",
    websiteOrigin: tenant.website_origin ?? "",
    owner,

    branches: (data?.branches ?? []).map((branch) => ({
      branchId: branch.branch_id,
      name: branch.name ?? "",
      locationType: branch.location_type ?? "branch",
      address: branch.address ?? "",
      town: branch.town ?? "",
      phone: branch.phone ?? "",
      email: branch.email ?? "",
      timezone: branch.timezone ?? "Africa/Nairobi",
      minAdvanceNoticeHours:
        branch.min_advance_notice_hours ?? 2,
      maxAdvanceBookingDays:
        branch.max_advance_booking_days ?? 90,
      cancellationWindowHours:
        branch.cancellation_window_hours ?? 24,
      isActive: Boolean(branch.is_active),
    })),

    paymentAccounts: (data?.paymentAccounts ?? []).map(
      (account) => ({
        accountId: account.account_id,
        provider: account.provider ?? "mpesa",
        accountName: account.account_name ?? "",
        isActive: Boolean(account.is_active),
        credentialsText: "",
      }),
    ),
  };
}

function Section({
  icon: Icon,
  title,
  description,
  children,
}) {
  return (
    <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-5">
      <div className="flex items-center gap-3 pb-4 border-b border-slate-800">
        <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
          <Icon className="text-indigo-400" />
        </div>

        <div>
          <h2 className="font-semibold text-white">
            {title}
          </h2>

          <p className="text-xs text-slate-500 mt-1">
            {description}
          </p>
        </div>
      </div>

      {children}
    </section>
  );
}

export default function TenantFormPage() {
  const { tenantId } = useParams();
  const editMode = Boolean(tenantId);
  const navigate = useNavigate();

  const [pageLoading, setPageLoading] = useState(true);
  const [form, setForm] = useState(EMPTY);
  const [loading, setLoading] = useState(editMode);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPageLoading(false);
    }, 400);

    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!editMode) {
      setLoading(false);
      return undefined;
    }

    let alive = true;

    setLoading(true);
    setError(null);

    platformApi
      .getTenant(tenantId)
      .then((data) => {
        if (!alive) return;

        setForm(toForm(data));
      })
      .catch((err) => {
        if (!alive) return;

        setError(
          err?.message ?? "Failed to load tenant",
        );
      })
      .finally(() => {
        if (!alive) return;

        setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [editMode, tenantId]);

  function setField(key, value) {
    setForm((prev) => ({
      ...prev,
      [key]: value,
    }));
  }

  function updateOwner(key, value) {
    setForm((prev) => ({
      ...prev,
      owner: prev.owner
        ? {
            ...prev.owner,
            [key]: value,
          }
        : null,
    }));
  }

  function updateBranch(index, key, value) {
    setForm((prev) => ({
      ...prev,
      branches: prev.branches.map((item, i) =>
        i === index
          ? {
              ...item,
              [key]: value,
            }
          : item,
      ),
    }));
  }

  function updatePayment(index, key, value) {
    setForm((prev) => ({
      ...prev,
      paymentAccounts: prev.paymentAccounts.map(
        (item, i) =>
          i === index
            ? {
                ...item,
                [key]: value,
              }
            : item,
      ),
    }));
  }

  async function submit(e) {
    e.preventDefault();

    setSaving(true);
    setError(null);

    try {
      const payload = {
        name: form.name,
        slug: form.slug,
        subscriptionPlan: form.subscriptionPlan,
        defaultTimezone: form.defaultTimezone,
        primaryColor: form.primaryColor || null,
        secondaryColor: form.secondaryColor || null,
        logoPath: form.logoPath || null,
      };

      if (editMode) {
        payload.websiteOrigin = form.websiteOrigin || "";

        if (form.owner?.userId) {
          payload.owner = {
            ...form.owner,
          };

          if (!payload.owner.password) {
            delete payload.owner.password;
          }
        }

        payload.branches = form.branches.map(
          (branch) => ({
            ...branch,
          }),
        );
        payload.paymentAccounts =
          form.paymentAccounts.map((account) => {
            const value = {
              ...account,
            };

            delete value.credentialsText;

            if (account.credentialsText?.trim()) {
              try {
                value.credentials = JSON.parse(
                  account.credentialsText,
                );
              } catch {
                throw new Error(
                  `Invalid credentials JSON for "${account.accountName || "payment account"}".`,
                );
              }
            }

            return value;
          });

        await platformApi.updateTenant(
          tenantId,
          payload,
        );

        navigate(
          `/platform/tenants/${tenantId}`,
        );
      } else {
        const created =
          await platformApi.createTenant(payload);
        const id = created?.tenantId;
        navigate(
          id
            ? `/platform/tenants/${id}`
            : "/platform/tenants",
        );
      }
    } catch (err) {
      setError(
        err?.message ?? "Failed to save tenant",
      );
    } finally {
      setSaving(false);
    }
  }
  if (pageLoading) {
    return (
      <div className="p-6 space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (loading) {
    return (
      <LoadingState label="Loading complete tenant package…" />
    );
  }

  return (
    <div className="max-w-full space-y-5">

      <Button variant="ghost" icon={RiArrowLeftLine} onClick={() => navigate(-1)}>
        Back
      </Button>
      <PageHeader
        eyebrow="Platform / Tenants"
        title={editMode ? "Edit Tenant" : "Add Tenant"}
        lede={
          editMode
            ? "Edit the tenant package, Owner, branches and payment infrastructure."
            : "Create a new tenant business on the platform."
        }
      />

      {error && <ErrorState message={error} />}

      <form
        onSubmit={submit}
        className="space-y-5"
      >
        <Section
          icon={RiBuildingLine}
          title="Business identity & subscription"
          description="These fields match the tenant onboarding wizard."
        >
          <div className="grid md:grid-cols-2 gap-4">
            <FormField
              label="Business name"
              required
            >
              <Input
                required
                value={form.name}
                onChange={(e) =>
                  setField(
                    "name",
                    e.target.value,
                  )
                }
              />
            </FormField>

            <FormField
              label="Slug"
              required
            >
              <Input
                required
                value={form.slug}
                onChange={(e) =>
                  setField(
                    "slug",
                    e.target.value
                      .toLowerCase()
                      .replace(
                        /[^a-z0-9-]/g,
                        "-",
                      )
                      .replace(
                        /-+/g,
                        "-",
                      ),
                  )
                }
              />
            </FormField>

            <FormField
              label="Subscription plan"
              required
            >
              <Select
                value={form.subscriptionPlan}
                onChange={(e) =>
                  setField(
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

            <FormField
              label="Default timezone"
              required
            >
              <Input
                value={form.defaultTimezone}
                onChange={(e) =>
                  setField(
                    "defaultTimezone",
                    e.target.value,
                  )
                }
              />
            </FormField>

            {editMode && (
              <FormField
                label="Website origin"
                hint="Allow this tenant's website to call the API. Enter its exact HTTPS origin, such as https://royal-beauty-hub.netlify.app."
              >
                <Input
                  type="url"
                  value={form.websiteOrigin}
                  onChange={(e) => setField("websiteOrigin", e.target.value)}
                  placeholder="https://your-site.netlify.app"
                />
              </FormField>
            )}

            <FormField label="Logo path / URL">
              <Input
                value={form.logoPath}
                onChange={(e) =>
                  setField(
                    "logoPath",
                    e.target.value,
                  )
                }
              />
            </FormField>

            <FormField label="Primary color">
              <Input
                type="color"
                value={
                  form.primaryColor ||
                  "#4f46e5"
                }
                onChange={(e) =>
                  setField(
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
                value={
                  form.secondaryColor ||
                  "#0f172a"
                }
                onChange={(e) =>
                  setField(
                    "secondaryColor",
                    e.target.value,
                  )
                }
                className="h-11 p-1"
              />
            </FormField>
          </div>
        </Section>

        {editMode && form.owner && (
          <Section
            icon={RiUserLine}
            title="Owner account"
            description="Owner details are loaded from the existing tenant account. Leave password blank to keep the current password."
          >
            <div className="grid md:grid-cols-2 gap-4">
              <FormField label="Owner name">
                <Input
                  value={
                    form.owner.name ?? ""
                  }
                  onChange={(e) =>
                    updateOwner(
                      "name",
                      e.target.value,
                    )
                  }
                />
              </FormField>

              <FormField label="Owner email">
                <Input
                  type="email"
                  value={
                    form.owner.email ?? ""
                  }
                  onChange={(e) =>
                    updateOwner(
                      "email",
                      e.target.value,
                    )
                  }
                />
              </FormField>

              <FormField label="Phone">
                <Input
                  value={
                    form.owner.phone ?? ""
                  }
                  onChange={(e) =>
                    updateOwner(
                      "phone",
                      e.target.value,
                    )
                  }
                />
              </FormField>

              <FormField label="Status">
                <Select
                  value={
                    form.owner.status ??
                    "active"
                  }
                  onChange={(e) =>
                    updateOwner(
                      "status",
                      e.target.value,
                    )
                  }
                >
                  <option value="active">
                    Active
                  </option>

                  <option value="suspended">
                    Suspended
                  </option>

                  <option value="inactive">
                    Inactive
                  </option>
                </Select>
              </FormField>

              <FormField
                label="New password"
                hint="Optional. Leave blank to keep the current password."
              >
                <PasswordField
                  value={form.owner.password ?? ""}
                  onChange={(e) =>
                    updateOwner(
                      "password",
                      e.target.value,
                    )
                  }
                  autoComplete="new-password"
                />
              </FormField>

              <div className="rounded-xl bg-slate-950/40 border border-slate-800 p-3 text-sm">
                <p className="text-[11px] uppercase tracking-widest text-slate-600">
                  MFA
                </p>

                <p className="text-slate-300 mt-1">
                  {form.owner.totpEnabled
                    ? "Enabled"
                    : "Not enabled"}
                </p>
              </div>
            </div>
          </Section>
        )}

        {editMode && (
          <Section
            icon={RiMapPinLine}
            title="Branches"
            description="All existing tenant branches are loaded here and can be edited without changing their IDs."
          >
            {form.branches.length === 0 ? (
              <p className="text-sm text-slate-500">
                No branches configured.
              </p>
            ) : (
              form.branches.map(
                (branch, index) => (
                  <div
                    key={
                      branch.branchId ??
                      `branch-${index}`
                    }
                    className="rounded-xl border border-slate-800 p-4 space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <p className="font-medium text-white">
                        {branch.name ||
                          `Branch ${
                            index + 1
                          }`}
                      </p>

                      <span className="text-xs text-slate-600">
                        {branch.branchId}
                      </span>
                    </div>

                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                      <FormField label="Branch name">
                        <Input
                          value={branch.name}
                          onChange={(e) =>
                            updateBranch(
                              index,
                              "name",
                              e.target.value,
                            )
                          }
                        />
                      </FormField>

                      <FormField label="Location type">
                        <Select
                          value={
                            branch.locationType
                          }
                          onChange={(e) =>
                            updateBranch(
                              index,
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
                          value={
                            branch.town
                          }
                          onChange={(e) =>
                            updateBranch(
                              index,
                              "town",
                              e.target.value,
                            )
                          }
                        />
                      </FormField>

                      <FormField label="Address">
                        <Input
                          value={
                            branch.address
                          }
                          onChange={(e) =>
                            updateBranch(
                              index,
                              "address",
                              e.target.value,
                            )
                          }
                        />
                      </FormField>

                      <FormField label="Phone">
                        <Input
                          value={
                            branch.phone
                          }
                          onChange={(e) =>
                            updateBranch(
                              index,
                              "phone",
                              e.target.value,
                            )
                          }
                        />
                      </FormField>

                      <FormField label="Email">
                        <Input
                          type="email"
                          value={
                            branch.email
                          }
                          onChange={(e) =>
                            updateBranch(
                              index,
                              "email",
                              e.target.value,
                            )
                          }
                        />
                      </FormField>

                      <FormField label="Timezone">
                        <Input
                          value={
                            branch.timezone
                          }
                          onChange={(e) =>
                            updateBranch(
                              index,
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
                            branch.minAdvanceNoticeHours
                          }
                          onChange={(e) =>
                            updateBranch(
                              index,
                              "minAdvanceNoticeHours",
                              Number(
                                e.target.value,
                              ),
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
                            branch.maxAdvanceBookingDays
                          }
                          onChange={(e) =>
                            updateBranch(
                              index,
                              "maxAdvanceBookingDays",
                              Number(
                                e.target.value,
                              ),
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
                            branch.cancellationWindowHours
                          }
                          onChange={(e) =>
                            updateBranch(
                              index,
                              "cancellationWindowHours",
                              Number(
                                e.target.value,
                              ),
                            )
                          }
                        />
                      </FormField>

                      <FormField label="Status">
                        <Select
                          value={
                            branch.isActive
                              ? "active"
                              : "inactive"
                          }
                          onChange={(e) =>
                            updateBranch(
                              index,
                              "isActive",
                              e.target.value ===
                                "active",
                            )
                          }
                        >
                          <option value="active">
                            Active
                          </option>

                          <option value="inactive">
                            Inactive
                          </option>
                        </Select>
                      </FormField>
                    </div>
                  </div>
                ),
              )
            )}
          </Section>
        )}

        {editMode && (
          <Section
            icon={RiMoneyDollarCircleLine}
            title="Payment infrastructure"
            description="Metadata is loaded. Existing secrets are never fetched; enter new credentials only when rotating them."
          >
            {form.paymentAccounts.length ===
            0 ? (
              <p className="text-sm text-slate-500">
                No payment accounts configured.
              </p>
            ) : (
              form.paymentAccounts.map(
                (account, index) => (
                  <div
                    key={
                      account.accountId ??
                      `payment-${index}`
                    }
                    className="rounded-xl border border-slate-800 p-4 space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <p className="font-medium text-white">
                        {account.accountName ||
                          `Payment account ${
                            index + 1
                          }`}
                      </p>

                      <span className="text-xs text-slate-600">
                        {account.accountId}
                      </span>
                    </div>

                    <div className="grid md:grid-cols-2 gap-4">
                      <FormField label="Provider">
                        <Select
                          value={
                            account.provider
                          }
                          onChange={(e) =>
                            updatePayment(
                              index,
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

                      <FormField label="Account name">
                        <Input
                          value={
                            account.accountName
                          }
                          onChange={(e) =>
                            updatePayment(
                              index,
                              "accountName",
                              e.target.value,
                            )
                          }
                        />
                      </FormField>

                      <FormField label="Status">
                        <Select
                          value={
                            account.isActive
                              ? "active"
                              : "inactive"
                          }
                          onChange={(e) =>
                            updatePayment(
                              index,
                              "isActive",
                              e.target.value ===
                                "active",
                            )
                          }
                        >
                          <option value="active">
                            Active
                          </option>

                          <option value="inactive">
                            Inactive
                          </option>
                        </Select>
                      </FormField>

                      <FormField
                        label="New credentials JSON"
                        hint="Optional. Leave blank to keep the encrypted credentials already stored."
                      >
                        <Textarea
                          rows={5}
                          value={
                            account.credentialsText
                          }
                          onChange={(e) =>
                            updatePayment(
                              index,
                              "credentialsText",
                              e.target.value,
                            )
                          }
                          spellCheck="false"
                          placeholder='{"consumerKey": "..."}'
                        />
                      </FormField>
                    </div>
                  </div>
                ),
              )
            )}
          </Section>
        )}

        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            disabled={saving}
            onClick={() => navigate(-1)}
          >
            Cancel
          </Button>

          <Button
            type="submit"
            icon={RiSaveLine}
            loading={saving}
          >
            {editMode
              ? "Save all changes"
              : "Create tenant"}
          </Button>
        </div>
      </form>
    </div>
  );
}
