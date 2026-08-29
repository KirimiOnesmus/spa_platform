import { useEffect, useState } from "react";
import Skeleton from "../../components/ui/Skeleton";
import { RiArchiveLine, RiAddLine, RiAlertLine } from "react-icons/ri";
import { TableShell, Table } from "../../components/ui/DataTable";
import Button from "../../components/ui/Button";
import StatusBadge from "../../components/ui/StatusBadge";
import { EmptyState } from "../../components/ui/States";

const INVENTORY = [
  {
    id: "i1",
    product: "Royal Argan Oil",
    branch: "Westlands",
    available: 50,
    threshold: 10,
    status: "Active",
  },
  {
    id: "i2",
    product: "Hair Mask",
    branch: "Westlands",
    available: 4,
    threshold: 10,
    status: "Active",
  },
  {
    id: "i3",
    product: "Body Scrub",
    branch: "Nairobi CBD",
    available: 14,
    threshold: 5,
    status: "Active",
  },
  {
    id: "i4",
    product: "Facial Serum",
    branch: "Thika Road",
    available: 2,
    threshold: 5,
    status: "Active",
  },
  {
    id: "i5",
    product: "Nail Polish Set",
    branch: "Westlands",
    available: 22,
    threshold: 8,
    status: "Active",
  },
];

const COLS = [
  {
    key: "product",
    label: "Product",
    render: (r) => (
      <span className="font-medium text-slate-200">{r.product}</span>
    ),
  },
  { key: "branch", label: "Branch" },
  {
    key: "available",
    label: "Stock",
    render: (r) => (
      <div className="flex items-center gap-2">
        <span
          className={`font-mono font-semibold ${r.available <= r.threshold ? "text-amber-400" : "text-slate-300"}`}
        >
          {r.available}
        </span>
        {r.available <= r.threshold && (
          <RiAlertLine className="text-amber-400 text-xs" title="Low stock" />
        )}
      </div>
    ),
  },
  {
    key: "threshold",
    label: "Min stock",
    render: (r) => (
      <span className="text-slate-500 font-mono">{r.threshold}</span>
    ),
  },
  {
    key: "low",
    label: "Low stock?",
    render: (r) => (
      <StatusBadge status={r.available <= r.threshold ? "Low" : "Active"} />
    ),
  },
];

export default function InventoryPage() {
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

  const filtered = INVENTORY.filter(
    (i) =>
      i.product.toLowerCase().includes(search.toLowerCase()) ||
      i.branch.toLowerCase().includes(search.toLowerCase()),
  );
  const lowCount = INVENTORY.filter((i) => i.available <= i.threshold).length;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Inventory</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {INVENTORY.length} products tracked
            {lowCount > 0 && (
              <span className="text-amber-400 ml-2">
                · {lowCount} low stock
              </span>
            )}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary">Transfer Stock</Button>
          <Button icon={RiAddLine}>Stock Adjustment</Button>
        </div>
      </div>

      <TableShell search={search} onSearch={setSearch}>
        {filtered.length === 0 ? (
          <EmptyState icon={RiArchiveLine} title="No inventory found." />
        ) : (
          <Table cols={COLS} rows={filtered} />
        )}
      </TableShell>
    </div>
  );
}
