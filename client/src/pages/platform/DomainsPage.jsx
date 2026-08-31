import { RiGlobalLine } from "react-icons/ri";
import { EmptyState, PageHeader } from "./api/apiManagementShared";

export default function DomainsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Domains"
        description="Custom domains for tenant frontends are not connected to the API yet."
      />
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <EmptyState
          icon={RiGlobalLine}
          title="Custom domains are not available yet"
          description="There is no backend for registering, verifying, or binding custom domains. This screen is reserved until that work is implemented."
        />
      </div>
    </div>
  );
}
