import { useEffect, useState,useMemo } from "react";
import Skeleton from "../../components/ui/Skeleton";
import {
  RiAddLine,
  RiCheckLine,
  RiGlobalLine,
  RiSearchLine,
} from "react-icons/ri";
import Button from "../../components/ui/Button";
import { Input, Select } from "../../components/ui/FormField";
import StatusBadge from "../../components/ui/StatusBadge";
import { EmptyState, Metric, PageHeader } from "./api/apiManagementShared";

const seed = [];
export default function DomainsPage() {
  const [loading, setLoading] = useState(true);
   const [domains, setDomains] = useState(seed);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 400);
    return () => clearTimeout(t);
  }, []);

    const filtered = useMemo(
    () =>
      domains.filter(
        (d) =>
          (!search ||
            `${d.domain} ${d.tenantName}`
              .toLowerCase()
              .includes(search.toLowerCase())) &&
          (!status || d.status === status),
      ),
    [domains, search, status],
  );
  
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
        title="Domains"
        description="Manage custom domains connected to tenant frontends."
        actions={
          <Button
            icon={RiAddLine}
            onClick={() =>
              setDomains((d) => [
                ...d,
                {
                  domain: "new-domain.example",
                  tenantName: "Unassigned",
                  status: "pending",
                },
              ])
            }
          >
            Add domain
          </Button>
        }
      />
      <div className="grid sm:grid-cols-3 gap-4">
        <Metric label="Domains" value={domains.length} icon={RiGlobalLine} />
        <Metric
          label="Verified"
          value={domains.filter((d) => d.status === "confirmed").length}
          icon={RiCheckLine}
        />
        <Metric
          label="Pending"
          value={domains.filter((d) => d.status === "pending").length}
          icon={RiGlobalLine}
        />
      </div>
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 grid md:grid-cols-2 gap-3">
        <div className="relative">
          <RiSearchLine className="absolute left-3 top-3 text-slate-500" />
          <Input
            className="pl-9"
            placeholder="Search domain or tenant"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="confirmed">Verified</option>
          <option value="pending">Pending</option>
        </Select>
      </div>
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800">
          <h2 className="font-semibold text-white">Custom domains</h2>
          <p className="text-xs text-slate-500 mt-1">
            Domain verification can be connected to DNS instructions when
            backend support is enabled.
          </p>
        </div>
        {filtered.length ? (
          <div className="divide-y divide-slate-800">
            {filtered.map((d, i) => (
              <div
                key={`${d.domain}-${i}`}
                className="px-5 py-4 flex items-center justify-between"
              >
                <div>
                  <p className="font-medium text-white">{d.domain}</p>
                  <p className="text-sm text-slate-500 mt-1">{d.tenantName}</p>
                </div>
                <StatusBadge status={d.status} />
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={RiGlobalLine}
            title="No domains configured"
            description="Add a custom domain when a tenant needs a branded frontend address."
            action={
              <Button
                icon={RiAddLine}
                onClick={() =>
                  setDomains([
                    {
                      domain: "new-domain.example",
                      tenantName: "Unassigned",
                      status: "pending",
                    },
                  ])
                }
              >
                Add domain
              </Button>
            }
          />
        )}
      </div>
    </div>
  );
}
