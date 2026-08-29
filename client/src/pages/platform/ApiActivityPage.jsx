import { useEffect, useState, useMemo } from "react";
import Skeleton from "../../components/ui/Skeleton";
import {
  //   RiActivityLine,
  RiSearchLine,
  RiShieldCheckLine,
  RiTimeLine,
} from "react-icons/ri";
import { Input, Select } from "../../components/ui/FormField";
import { EmptyState, Metric, PageHeader } from "./api/apiManagementShared";
const events = [];
export default function ApiActivityPage() {
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const filtered = useMemo(
    () =>
      events.filter(
        (e) =>
          (!search ||
            `${e.client} ${e.event}`
              .toLowerCase()
              .includes(search.toLowerCase())) &&
          (!type || e.type === type),
      ),
    [search, type],
  );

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

  return (
    <div className="space-y-6">
      <PageHeader
        title="API Activity"
        description="Monitor API client usage and security events."
      />
      <div className="grid sm:grid-cols-3 gap-4">
        <Metric
          label="Events"
          value={events.length}
          //  icon={RiActivityLine}
        />
        <Metric
          label="Successful"
          value={events.filter((e) => e.type === "success").length}
          icon={RiShieldCheckLine}
        />
        <Metric
          label="Latest"
          value={events.length ? "Recent" : "—"}
          icon={RiTimeLine}
        />
      </div>
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 grid md:grid-cols-2 gap-3">
        <div className="relative">
          <RiSearchLine className="absolute left-3 top-3 text-slate-500" />
          <Input
            className="pl-9"
            placeholder="Search client or event"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All events</option>
          <option value="success">Successful</option>
          <option value="denied">Denied</option>
        </Select>
      </div>
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800">
          <h2 className="font-semibold text-white">Recent activity</h2>
          <p className="text-xs text-slate-500 mt-1">
            Activity will appear here when API audit events are available.
          </p>
        </div>
        {filtered.length ? (
          <div className="divide-y divide-slate-800">
            {filtered.map((e, i) => (
              <div key={i} className="px-5 py-4 flex justify-between">
                <div>
                  <p className="text-sm text-white">{e.event}</p>
                  <p className="text-xs text-slate-500 mt-1">{e.client}</p>
                </div>
                <p className="text-xs text-slate-600">{e.time}</p>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            // icon={RiActivityLine}
            title="No API activity yet"
            description="Requests, authentication events, secret rotations and denied requests will appear here once API activity logging is connected."
          />
        )}
      </div>
    </div>
  );
}
