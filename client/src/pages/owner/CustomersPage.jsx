import { useEffect, useState } from "react";
import Skeleton from "../../components/ui/Skeleton";
import { RiUserLine, RiAddLine, RiEyeLine } from "react-icons/ri";
import { TableShell, Table } from "../../components/ui/DataTable";
import Button from "../../components/ui/Button";
import StatusBadge from "../../components/ui/StatusBadge";
import { EmptyState } from "../../components/ui/States";

const CUSTOMERS = [
  {
    id: "c1",
    name: "Jane Doe",
    email: "jane@example.com",
    phone: "+254 712 345 678",
    appointments: 12,
    orders: 4,
    since: "Jan 2025",
    status: "Active",
  },
  {
    id: "c2",
    name: "Mary Wanjiku",
    email: "mary@example.com",
    phone: "+254 722 456 789",
    appointments: 8,
    orders: 2,
    since: "Mar 2025",
    status: "Active",
  },
  {
    id: "c3",
    name: "Ann Njeri",
    email: "ann@example.com",
    phone: "+254 733 567 890",
    appointments: 5,
    orders: 1,
    since: "Jun 2025",
    status: "Active",
  },
  {
    id: "c4",
    name: "Rose Kamau",
    email: "rose@example.com",
    phone: "+254 700 123 456",
    appointments: 3,
    orders: 6,
    since: "Aug 2025",
    status: "Active",
  },
  {
    id: "c5",
    name: "Faith Mwangi",
    email: "faith@example.com",
    phone: "+254 711 234 567",
    appointments: 1,
    orders: 0,
    since: "Aug 2026",
    status: "Active",
  },
];

const COLS = [
  {
    key: "name",
    label: "Customer",
    render: (r) => (
      <div className="flex items-center gap-3">
        <div className="w-7 h-7 rounded-full bg-indigo-600/20 border border-indigo-500/20 flex items-center justify-center text-indigo-300 text-xs font-bold shrink-0">
          {r.name[0]}
        </div>
        <div>
          <p className="font-medium text-slate-200 text-sm">{r.name}</p>
          <p className="text-xs text-slate-500">{r.email}</p>
        </div>
      </div>
    ),
  },
  { key: "phone", label: "Phone" },
  {
    key: "appointments",
    label: "Appts",
    render: (r) => <span className="text-slate-300">{r.appointments}</span>,
  },
  {
    key: "orders",
    label: "Orders",
    render: (r) => <span className="text-slate-300">{r.orders}</span>,
  },
  { key: "since", label: "Customer since" },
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
        aria-label={`View ${r.name}`}
        className="p-1.5 rounded-lg text-slate-600 hover:text-indigo-400 hover:bg-indigo-500/10 transition-colors"
      >
        <RiEyeLine />
      </button>
    ),
  },
];

export default function CustomersPage() {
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

  const filtered = CUSTOMERS.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.email.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Customers</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {CUSTOMERS.length} registered customers
          </p>
        </div>
        <Button icon={RiAddLine}>Add Customer</Button>
      </div>

      <TableShell search={search} onSearch={setSearch}>
        {filtered.length === 0 ? (
          <EmptyState
            icon={RiUserLine}
            title="No customers found."
            body="Try a different search term."
          />
        ) : (
          <Table cols={COLS} rows={filtered} />
        )}
      </TableShell>
    </div>
  );
}
