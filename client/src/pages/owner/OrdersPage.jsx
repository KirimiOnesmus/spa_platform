import { useEffect, useState } from "react";
import Skeleton from "../../components/ui/Skeleton";
import { RiShoppingCartLine } from "react-icons/ri";
import { TableShell, Table } from "../../components/ui/DataTable";
import StatusBadge from "../../components/ui/StatusBadge";
import { EmptyState } from "../../components/ui/States";

const ORDERS = [
  {
    id: "ORD-1023",
    customer: "Jane Doe",
    product: "Royal Argan Oil",
    branch: "Westlands",
    amount: "KES 2,500",
    date: "25 Aug 2026",
    status: "Processing",
  },
  {
    id: "ORD-1022",
    customer: "Mary Wanjiku",
    product: "Hair Treatment Kit",
    branch: "Nairobi CBD",
    amount: "KES 4,000",
    date: "25 Aug 2026",
    status: "Paid",
  },
  {
    id: "ORD-1021",
    customer: "Ann Njeri",
    product: "Body Scrub Set",
    branch: "Westlands",
    amount: "KES 3,200",
    date: "24 Aug 2026",
    status: "Delivered",
  },
  {
    id: "ORD-1020",
    customer: "Rose Kamau",
    product: "Facial Kit",
    branch: "Thika Road",
    amount: "KES 1,800",
    date: "24 Aug 2026",
    status: "Dispatched",
  },
  {
    id: "ORD-1019",
    customer: "Faith Mwangi",
    product: "Nail Kit",
    branch: "Westlands",
    amount: "KES 900",
    date: "23 Aug 2026",
    status: "Cancelled",
  },
];

const COLS = [
  {
    key: "id",
    label: "Order",
    render: (r) => (
      <span className="font-mono text-xs text-slate-400">{r.id}</span>
    ),
  },
  {
    key: "customer",
    label: "Customer",
    render: (r) => (
      <span className="font-medium text-slate-200">{r.customer}</span>
    ),
  },
  { key: "product", label: "Product" },
  { key: "branch", label: "Branch" },
  {
    key: "amount",
    label: "Amount",
    render: (r) => (
      <span className="text-emerald-400 font-medium">{r.amount}</span>
    ),
  },
  {
    key: "date",
    label: "Date",
    render: (r) => <span className="text-slate-500 text-xs">{r.date}</span>,
  },
  {
    key: "status",
    label: "Status",
    render: (r) => <StatusBadge status={r.status} />,
  },
];

export default function OrdersPage() {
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
 
  const filtered = ORDERS.filter(
    (o) =>
      o.id.toLowerCase().includes(search.toLowerCase()) ||
      o.customer.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-white">Orders</h1>
        <p className="text-sm text-slate-500 mt-0.5">{ORDERS.length} orders</p>
      </div>

      <TableShell search={search} onSearch={setSearch}>
        {filtered.length === 0 ? (
          <EmptyState icon={RiShoppingCartLine} title="No orders found." />
        ) : (
          <Table cols={COLS} rows={filtered} />
        )}
      </TableShell>
    </div>
  );
}
