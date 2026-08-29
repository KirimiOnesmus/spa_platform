import { useEffect, useState } from "react";
import Skeleton from "../../components/ui/Skeleton";
import { RiAddLine, RiTeamLine, RiEditLine } from "react-icons/ri";
import { TableShell, Table } from "../../components/ui/DataTable";
import Button from "../../components/ui/Button";
import StatusBadge from "../../components/ui/StatusBadge";
import { EmptyState } from "../../components/ui/States";

const STAFF = [
  {
    id: "st1",
    name: "Mary Achieng",
    role: "Therapist",
    branch: "Westlands",
    email: "mary@rbh.com",
    phone: "+254 700 100 200",
    status: "Active",
  },
  {
    id: "st2",
    name: "Ann Njeri",
    role: "Aesthetician",
    branch: "Westlands",
    email: "ann@rbh.com",
    phone: "+254 700 100 300",
    status: "Active",
  },
  {
    id: "st3",
    name: "Grace Wambua",
    role: "Nail Technician",
    branch: "Nairobi CBD",
    email: "grace@rbh.com",
    phone: "+254 700 100 400",
    status: "Active",
  },
  {
    id: "st4",
    name: "Lucy Kamau",
    role: "Therapist",
    branch: "Thika Road",
    email: "lucy@rbh.com",
    phone: "+254 700 100 500",
    status: "Active",
  },
  {
    id: "st5",
    name: "Diana Otieno",
    role: "Receptionist",
    branch: "Westlands",
    email: "diana@rbh.com",
    phone: "+254 700 100 600",
    status: "Inactive",
  },
];

const COLS = [
  {
    key: "name",
    label: "Staff Member",
    render: (r) => (
      <div className="flex items-center gap-3">
        <div className="w-7 h-7 rounded-full bg-violet-600/20 border border-violet-500/20 flex items-center justify-center text-violet-300 text-xs font-bold shrink-0">
          {r.name[0]}
        </div>
        <div>
          <p className="font-medium text-slate-200 text-sm">{r.name}</p>
          <p className="text-xs text-slate-500">{r.email}</p>
        </div>
      </div>
    ),
  },
  { key: "role", label: "Role" },
  { key: "branch", label: "Branch" },
  { key: "phone", label: "Phone" },
  {
    key: "status",
    label: "Status",
    render: (r) => <StatusBadge status={r.status} />,
  },
  {
    key: "actions",
    label: "",
    render: (r) => (
      <button
        type="button"
        aria-label={`Edit ${r.name}`}
        className="p-1.5 rounded-lg text-slate-600 hover:text-indigo-400 hover:bg-indigo-500/10 transition-colors"
      >
        <RiEditLine />
      </button>
    ),
  },
];

export default function StaffPage() {
  const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    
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

  const filtered = STAFF.filter(
    (s) =>
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.role.toLowerCase().includes(search.toLowerCase()) ||
      s.branch.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Staff</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {STAFF.length} team members
          </p>
        </div>
        <Button icon={RiAddLine}>Add Staff</Button>
      </div>

      <TableShell search={search} onSearch={setSearch}>
        {filtered.length === 0 ? (
          <EmptyState
            icon={RiTeamLine}
            title="No staff found."
            body="Try a different search term."
          />
        ) : (
          <Table cols={COLS} rows={filtered} />
        )}
      </TableShell>
    </div>
  );
}
