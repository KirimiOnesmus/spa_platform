import { useParams } from "react-router-dom";
import { RiGlobalLine } from "react-icons/ri";
import { BackLink, EmptyState, PageHeader } from "./api/apiManagementShared";

export default function DomainDetailsPage() {
  const { domainId } = useParams();

  return (
    <div className="max-w-full space-y-6">
      <BackLink to="/platform/api-clients/domains">Domains</BackLink>
      <PageHeader
        title={domainId || "Custom domain"}
        description="Domain verification is not connected to the API yet."
      />
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <EmptyState
          icon={RiGlobalLine}
          title="Domain management is not available yet"
          description="DNS records and verification will appear here once custom-domain support is added on the server."
        />
      </div>
    </div>
  );
}
