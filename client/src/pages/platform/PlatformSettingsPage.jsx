import { useCallback, useEffect, useMemo, useState } from "react";
import {
  RiAlertLine,
  RiCheckLine,
  RiGlobalLine,
  RiLockLine,
  RiRefreshLine,
  RiSaveLine,
  RiSettings3Line,
  RiShieldCheckLine,
  RiTimeLine,
  RiCalendarLine,
  RiNotification3Line,
} from "react-icons/ri";
import { platformApi } from "../../lib/api";
import Button from "../../components/ui/Button";
import Skeleton from "../../components/ui/Skeleton";

const GROUPS = [
  {
    id: "general",
    label: "General",
    description: "Platform identity and tenant defaults",
    icon: RiGlobalLine,
    keys: [
      "platform.name",
      "platform.support_email",
      "platform.default_timezone",
      "platform.default_currency",
    ],
  },
  {
    id: "security",
    label: "Security",
    description: "Authentication and access policies",
    icon: RiShieldCheckLine,
    keys: [
      "security.session_timeout_minutes",
      "security.max_login_attempts",
      "security.password_min_length",
    ],
  },
  {
    id: "booking",
    label: "Booking defaults",
    description: "Defaults inherited by newly created branches",
    icon: RiCalendarLine,
    keys: [
      "booking.default_min_advance_hours",
      "booking.default_max_advance_days",
      "booking.default_cancellation_hours",
    ],
  },
  {
    id: "notifications",
    label: "Notifications & audit",
    description: "Platform delivery and record retention",
    icon: RiNotification3Line,
    keys: [
      "notifications.email_enabled",
      "notifications.sms_enabled",
      "audit.retention_days",
    ],
  },
];

const OPERATIONAL_KEYS = [
  "platform.allow_new_tenants",
  "platform.maintenance_mode",
];

function SettingsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="space-y-2">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-4 w-[34rem]" />
      </div>

      <div className="grid lg:grid-cols-[230px_1fr] gap-6">
        <Skeleton className="h-64 w-full rounded-2xl" />
        <Skeleton className="h-[520px] w-full rounded-2xl" />
      </div>
    </div>
  );
}

function Field({ setting, value, onChange }) {
  const common =
    "w-full rounded-xl border border-black/20 bg-white px-3 py-2.5 text-sm text-black placeholder:text-black/40 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950/70 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-indigo-500/70 focus:outline-none focus:border-0";

  if (setting.type === "boolean") {
    return (
      <label
        className="
          flex items-center justify-between gap-4
          rounded-xl
          border border-black/15
          bg-gray-50
          px-4 py-3
          cursor-pointer
          transition-colors
          hover:bg-gray-100

          dark:border-slate-800
          dark:bg-slate-950/40
          dark:hover:bg-slate-900/60
        "
      >
        <div className="min-w-0">
          <p className="text-sm font-medium text-black dark:text-white">
            {setting.label}
          </p>

          <p className="text-xs mt-0.5 text-black/60 dark:text-slate-400">
            {setting.description}
          </p>
        </div>

        <span
          className={`
            relative inline-flex h-6 w-11 shrink-0 rounded-full
            transition-colors duration-200
            ${
              value
                ? "bg-indigo-600 dark:bg-indigo-500"
                : "bg-black/20 dark:bg-slate-700"
            }
          `}
        >
          <input
            type="checkbox"
            className="sr-only focus:outline-none focus:border-none"
            checked={Boolean(value)}
            onChange={(e) => onChange(e.target.checked)}
          />

          <span
            className={`
              absolute top-1 h-4 w-4 rounded-full
              bg-white
              shadow-sm
              transition-all duration-200
              ${value ? "left-6" : "left-1"}
            `}
          />
        </span>
      </label>
    );
  }

  let control;

  if (setting.type === "select") {
    control = (
      <select
        className={common}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
      >
        {setting.options?.map((option) => (
          <option
            key={option}
            value={option}
            className="bg-white text-black dark:bg-slate-900 dark:text-white"
          >
            {option}
          </option>
        ))}
      </select>
    );
  } else {
    control = (
      <input
        className={common}
        type={
          setting.type === "number"
            ? "number"
            : setting.type === "email"
              ? "email"
              : "text"
        }
        value={value ?? ""}
        min={setting.min}
        max={setting.max}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }

  return (
    <div>
      <label className="block text-sm font-medium text-black dark:text-white mb-1.5">
        {setting.label}
      </label>

      {control}

      <p className="text-xs text-black/60 dark:text-slate-400 mt-1.5 leading-5">
        {setting.description}
      </p>
    </div>
  );
}

export default function PlatformSettingsPage() {
  const [settings, setSettings] = useState([]);
  const [draft, setDraft] = useState({});
  const [activeGroup, setActiveGroup] = useState("general");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const load = useCallback(async (silent = false) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError(null);

    try {
      const data = await platformApi.getPlatformSettings();

      const normalizedData = Array.isArray(data) ? data : [];

      setSettings(normalizedData);

      setDraft(
        Object.fromEntries(
          normalizedData.map((setting) => [
            setting.key,
            setting.value,
          ]),
        ),
      );
    } catch (err) {
      setError(
        err.message ?? "Unable to load platform settings",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const settingMap = useMemo(
    () =>
      new Map(
        settings.map((setting) => [
          setting.key,
          setting,
        ]),
      ),
    [settings],
  );

  const changedKeys = useMemo(
    () =>
      settings
        .filter(
          (setting) =>
            String(draft[setting.key]) !==
            String(setting.value),
        )
        .map((setting) => setting.key),
    [draft, settings],
  );

  const active =
    GROUPS.find((group) => group.id === activeGroup) ??
    GROUPS[0];

  const update = (key, value) => {
    setNotice(null);

    setDraft((current) => ({
      ...current,
      [key]: value,
    }));
  };

  const save = async () => {
    if (!changedKeys.length) return;

    setSaving(true);
    setError(null);
    setNotice(null);

    try {
      const payload = Object.fromEntries(
        changedKeys.map((key) => [
          key,
          draft[key],
        ]),
      );

      const result =
        await platformApi.updatePlatformSettings(
          payload,
        );

      const updatedCount =
        result?.updated ?? changedKeys.length;

      setNotice(
        `${updatedCount} setting${
          updatedCount === 1 ? "" : "s"
        } saved successfully.`,
      );

      await load(true);
    } catch (err) {
      setError(
        err.message ??
          "Unable to save platform settings",
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <SettingsSkeleton />;
  }

  return (
    <div className="space-y-6 text-black dark:text-white">
      {/* HEADER */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div
            className="
              flex items-center gap-2
              text-indigo-700
              dark:text-indigo-400
              text-xs
              font-semibold
              uppercase
              tracking-widest
            "
          >
            <RiSettings3Line />
            <span>System / Settings</span>
          </div>

          <h1 className="text-2xl font-bold text-black dark:text-white mt-1">
            Platform Settings
          </h1>

          <p className="text-sm text-black/60 dark:text-slate-400 mt-1 max-w-2xl leading-6">
            Manage platform-wide defaults, security policies
            and operational controls. These settings apply above
            individual tenant configuration.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden sm:inline text-xs font-medium text-black/60 dark:text-slate-400">
            {changedKeys.length
              ? `${changedKeys.length} unsaved change${
                  changedKeys.length === 1
                    ? ""
                    : "s"
                }`
              : "All changes saved"}
          </span>

          <Button
            variant="secondary"
            icon={RiRefreshLine}
            onClick={() => load(true)}
            loading={refreshing}
          >
            Refresh
          </Button>

          <Button
            icon={RiSaveLine}
            onClick={save}
            loading={saving}
            disabled={!changedKeys.length}
          >
            Save changes
          </Button>
        </div>
      </div>

      {/* ERROR */}
      {error && (
        <div
          className="
            flex items-start gap-2
            rounded-xl
            border border-red-300
            bg-red-50
            px-4 py-3
            text-sm
            text-red-700

            dark:border-red-500/20
            dark:bg-red-500/10
            dark:text-red-300
          "
        >
          <RiAlertLine className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* SUCCESS */}
      {notice && (
        <div
          className="
            flex items-center gap-2
            rounded-xl
            border border-emerald-300
            bg-emerald-50
            px-4 py-3
            text-sm
            text-emerald-700

            dark:border-emerald-500/20
            dark:bg-emerald-500/10
            dark:text-emerald-300
          "
        >
          <RiCheckLine />
          <span>{notice}</span>
        </div>
      )}

      {/* CONTENT */}
      <div className="grid lg:grid-cols-[230px_minmax(0,1fr)] gap-6 items-start">
        {/* SIDEBAR */}
        <aside
          className="
            bg-white
            border border-black/15
            rounded-2xl
            p-2
            shadow-sm
            lg:sticky lg:top-5

            dark:bg-slate-900
            dark:border-slate-800
            dark:shadow-none
          "
        >
          <p
            className="
              px-3 pt-2 pb-2
              text-[10px]
              font-semibold
              uppercase
              tracking-[0.16em]
              text-black/60

              dark:text-slate-500
            "
          >
            Configuration
          </p>

          <div className="space-y-1">
            {GROUPS.map((group) => {
              const Icon = group.icon;
              const activeItem =
                group.id === activeGroup;

              return (
                <button
                  key={group.id}
                  type="button"
                  onClick={() =>
                    setActiveGroup(group.id)
                  }
                  className={`
                    w-full
                    text-left
                    rounded-xl
                    px-3 py-3
                    transition-colors
                    cursor-pointer
                    border

                    ${
                      activeItem
                        ? `
                          bg-indigo-50
                          border-indigo-200

                          dark:bg-indigo-600/15
                          dark:border-indigo-500/20
                        `
                        : `
                          border-transparent
                          hover:bg-gray-100

                          dark:hover:bg-slate-800/60
                        `
                    }
                  `}
                >
                  <div className="flex items-center gap-3">
                    <Icon
                      className={`
                        text-base

                        ${
                          activeItem
                            ? `
                              text-indigo-700
                              dark:text-indigo-400
                            `
                            : `
                              text-black
                              dark:text-slate-500
                            `
                        }
                      `}
                    />

                    <span
                      className={`
                        text-sm
                        font-semibold

                        ${
                          activeItem
                            ? `
                              text-indigo-700
                              dark:text-indigo-300
                            `
                            : `
                              text-black
                              dark:text-slate-300
                            `
                        }
                      `}
                    >
                      {group.label}
                    </span>
                  </div>

                  <p
                    className="
                      text-[11px]
                      mt-1
                      pl-7
                      leading-4
                      text-black/60

                      dark:text-slate-500
                    "
                  >
                    {group.description}
                  </p>
                </button>
              );
            })}
          </div>
        </aside>

        {/* MAIN */}
        <main className="space-y-5">
          {/* SETTINGS */}
          <section
            className="
              bg-white
              border border-black/15
              rounded-2xl
              overflow-hidden
              shadow-sm

              dark:bg-slate-900
              dark:border-slate-800
              dark:shadow-none
            "
          >
            <div
              className="
                px-5 py-4
                border-b border-black/10
                flex items-center justify-between
                gap-4

                dark:border-slate-800
              "
            >
              <div>
                <h2 className="font-semibold text-sm text-black dark:text-white">
                  {active.label}
                </h2>

                <p className="text-xs mt-0.5 text-black/60 dark:text-slate-400">
                  {active.description}
                </p>
              </div>

              <span
                className="
                  text-[10px]
                  uppercase
                  tracking-widest
                  font-medium
                  text-black/50

                  dark:text-slate-500

                  whitespace-nowrap
                "
              >
                {active.keys.length} settings
              </span>
            </div>

            <div className="p-5 space-y-5">
              {active.keys.map((key) => {
                const setting =
                  settingMap.get(key);

                if (!setting) return null;

                return (
                  <Field
                    key={key}
                    setting={setting}
                    value={draft[key]}
                    onChange={(value) =>
                      update(key, value)
                    }
                  />
                );
              })}
            </div>
          </section>

          {/* OPERATIONAL CONTROLS */}
          {activeGroup === "general" && (
            <section
              className="
                bg-white
                border border-black/15
                rounded-2xl
                overflow-hidden
                shadow-sm

                dark:bg-slate-900
                dark:border-slate-800
                dark:shadow-none
              "
            >
              <div
                className="
                  px-5 py-4
                  border-b border-black/10
                  flex items-center gap-3

                  dark:border-slate-800
                "
              >
                <RiTimeLine className="text-indigo-700 dark:text-indigo-400" />

                <div>
                  <h2 className="font-semibold text-sm text-black dark:text-white">
                    Operational controls
                  </h2>

                  <p className="text-xs mt-0.5 text-black/60 dark:text-slate-400">
                    High-impact platform-wide switches
                  </p>
                </div>
              </div>

              <div className="p-5 space-y-3">
                {OPERATIONAL_KEYS.map((key) => {
                  const setting =
                    settingMap.get(key);

                  if (!setting) return null;

                  return (
                    <Field
                      key={key}
                      setting={setting}
                      value={draft[key]}
                      onChange={(value) =>
                        update(key, value)
                      }
                    />
                  );
                })}
              </div>
            </section>
          )}


          <div
            className="
              flex items-start gap-3
              rounded-xl
              border border-black/15
              bg-gray-50
              px-4 py-3
              text-xs
              text-black/70

              dark:border-slate-800
              dark:bg-slate-900/60
              dark:text-slate-400
            "
          >
            <RiLockLine
              className="
                text-black
                dark:text-slate-400
                shrink-0
                mt-0.5
              "
            />

            <span className="leading-5">
              Only System Admins can change platform
              settings. Updates are recorded in the
              platform audit log. Tenant-specific settings
              remain isolated from these defaults.
            </span>
          </div>
        </main>
      </div>
    </div>
  );
}