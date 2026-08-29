import { useEffect, useState } from "react";
import Skeleton from "../../components/ui/Skeleton";
import { RiAddLine, RiEditLine, RiScissorsLine } from "react-icons/ri";
import { TableShell, Table } from "../../components/ui/DataTable";
import StatusBadge from "../../components/ui/StatusBadge";
import Button from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/States";

// Mock data — replace with useQuery(() => fetch(`${VITE_API_URL}/services`))
const SERVICES = [
  {
    id: "s1",
    name: "Swedish Massage",
    category: "Massage",
    duration: "60 min",
    price: "KES 3,000",
    branch: "All branches",
    status: "Active",
  },
  {
    id: "s2",
    name: "Deep Tissue Massage",
    category: "Massage",
    duration: "90 min",
    price: "KES 4,500",
    branch: "Westlands",
    status: "Active",
  },
  {
    id: "s3",
    name: "Facial Treatment",
    category: "Facial",
    duration: "45 min",
    price: "KES 2,500",
    branch: "All branches",
    status: "Active",
  },
  {
    id: "s4",
    name: "Body Scrub",
    category: "Body",
    duration: "60 min",
    price: "KES 4,000",
    branch: "Nairobi CBD",
    status: "Active",
  },
  {
    id: "s5",
    name: "Manicure",
    category: "Nails",
    duration: "30 min",
    price: "KES 1,200",
    branch: "All branches",
    status: "Inactive",
  },
  {
    id: "s6",
    name: "Pedicure",
    category: "Nails",
    duration: "45 min",
    price: "KES 1,500",
    branch: "All branches",
    status: "Active",
  },
];

const COLS = [
  {
    key: "name",
    label: "Service",
    render: (r) => <span className="font-medium text-slate-200">{r.name}</span>,
  },
  {
    key: "category",
    label: "Category",
    render: (r) => <span className="text-slate-400">{r.category}</span>,
  },
  { key: "duration", label: "Duration" },
  {
    key: "price",
    label: "Price",
    render: (r) => (
      <span className="text-emerald-400 font-medium">{r.price}</span>
    ),
  },
  { key: "branch", label: "Branch" },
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

export default function ServicesPage() {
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


  const filtered = SERVICES.filter(
    (s) =>
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.category.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Services</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {SERVICES.length} services configured
          </p>
        </div>
        <Button icon={RiAddLine}>Add Service</Button>
      </div>

      <TableShell search={search} onSearch={setSearch} action={null}>
        {filtered.length === 0 ? (
          <EmptyState
            icon={RiScissorsLine}
            title="No services found."
            body="Try a different search term."
          />
        ) : (
          <Table cols={COLS} rows={filtered} />
        )}
      </TableShell>
    </div>
  );
}
