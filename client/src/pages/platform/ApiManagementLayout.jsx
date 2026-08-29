import { useEffect, useState } from "react";
import Skeleton from "../../components/ui/Skeleton";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  RiAppsLine,
  RiGlobalLine,
  RiLockLine,
  RiPulseLine,
} from "react-icons/ri";
import { PageHeader } from "./api/apiManagementShared";

const tabs = [
  {
    label: "Clients",
    path: "/platform/api-clients",
    icon: RiAppsLine,
    end: true,
  },
  {
    label: "Domains",
    path: "/platform/api-clients/domains",
    icon: RiGlobalLine,
  },
  {
    label: "API Scopes",
    path: "/platform/api-clients/scopes",
    icon: RiLockLine,
  },
  {
    label: "API Activity",
    path: "/platform/api-clients/activity",
    icon: RiPulseLine,
  },
];

export default function ApiManagementLayout() {
  const [loading, setLoading] = useState(true);

    const location = useLocation();
    
  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 400);
    return () => clearTimeout(t);
  }, []);
  if (loading)
    return (
      <div className="p-6 space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );

  const detailPage =
    /^\/platform\/api-clients\/[^/]+(?:\/edit)?$/.test(location.pathname) &&
    !location.pathname.startsWith("/platform/api-clients/domains") &&
    !location.pathname.startsWith("/platform/api-clients/scopes") &&
    !location.pathname.startsWith("/platform/api-clients/activity");

  if (detailPage) return <Outlet />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="API Clients"
        description="Manage API access, domains, permissions and activity for tenant frontends."
      />

      <div className="border-b border-slate-800 overflow-x-auto">
        <nav className="flex min-w-max gap-1" aria-label="API management">
          {tabs.map(({ label, path, icon: Icon, end }) => (
            <NavLink
              key={path}
              to={path}
              end={end}
              className={({ isActive }) =>
                `inline-flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                  isActive
                    ? "text-indigo-300 border-indigo-400"
                    : "text-slate-500 border-transparent hover:text-slate-200 hover:border-slate-700"
                }`
              }
            >
              <Icon />
              {label}
            </NavLink>
          ))}
        </nav>
      </div>

      <Outlet />
    </div>
  );
}
