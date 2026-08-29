import { useEffect, useState } from "react";
import Skeleton from "../../components/ui/Skeleton";
import { useParams } from "react-router-dom";
import { RiCheckLine, RiGlobalLine } from "react-icons/ri";
import Button from "../../components/ui/Button";
import StatusBadge from "../../components/ui/StatusBadge";
import { BackLink, CopyButton, PageHeader } from "./api/apiManagementShared";
export default function DomainDetailsPage() {
  const [loading, setLoading] = useState(true);
    const { domainId } = useParams();
  const [verified, setVerified] = useState(false);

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

  const domain = domainId || "custom-domain.example.com";
  return (
    <div className="max-w-full space-y-6">
      <BackLink to="/platform/api-clients/domains" children="Domains" />
      <PageHeader
        title={domain}
        description="Custom domain configuration and verification."
        actions={
          <Button icon={RiCheckLine} onClick={() => setVerified(true)}>
            Verify domain
          </Button>
        }
      />
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
            <RiGlobalLine className="text-indigo-400 text-xl" />
          </div>
          <div>
            <h2 className="font-semibold text-white">Domain status</h2>
            <div className="mt-2">
              <StatusBadge status={verified ? "confirmed" : "pending"} />
            </div>
          </div>
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <p className="text-xs text-slate-600">Tenant</p>
            <p className="text-slate-200 mt-1">Not assigned</p>
          </div>
          <div>
            <p className="text-xs text-slate-600">Domain</p>
            <p className="text-slate-200 mt-1">{domain}</p>
          </div>
        </div>
        <div>
          <h3 className="font-semibold text-white">DNS configuration</h3>
          <div className="mt-3 rounded-xl border border-slate-800 overflow-hidden">
            <div className="grid grid-cols-3 bg-slate-950 px-4 py-3 text-[10px] uppercase tracking-widest text-slate-600">
              <span>Type</span>
              <span>Name</span>
              <span>Value</span>
            </div>
            <div className="grid grid-cols-3 px-4 py-4 text-sm text-slate-300">
              <span>CNAME</span>
              <span>@</span>
              <span className="flex items-center gap-2 break-all">
                platform.example.com <CopyButton value="platform.example.com" />
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
