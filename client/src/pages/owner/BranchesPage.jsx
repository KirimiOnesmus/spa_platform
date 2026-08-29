import { useEffect, useState } from "react";
import Skeleton from "../../components/ui/Skeleton";
import {
  RiAddLine,
  RiBuildingLine,
  RiEditLine,
  RiMapPinLine,
} from "react-icons/ri";
import Button from "../../components/ui/Button";
import StatusBadge from "../../components/ui/StatusBadge";

const BRANCHES = [
  {
    id: "b1",
    name: "Westlands",
    manager: "Jane Kamau",
    phone: "+254 700 111 222",
    address: "Ring Road, Westlands",
    staff: 8,
    status: "Active",
  },
  {
    id: "b2",
    name: "Nairobi CBD",
    manager: "Peter Mwangi",
    phone: "+254 700 333 444",
    address: "Kenyatta Ave, CBD",
    staff: 6,
    status: "Active",
  },
  {
    id: "b3",
    name: "Thika Road",
    manager: "Mary Wambua",
    phone: "+254 700 555 666",
    address: "Thika Road Mall",
    staff: 4,
    status: "Active",
  },
];

export default function BranchesPage() {
  const [loading, setLoading] = useState(true);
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
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Branches</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {BRANCHES.length} branches
          </p>
        </div>
        <Button icon={RiAddLine}>Add Branch</Button>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {BRANCHES.map((b) => (
          <div
            key={b.id}
            className="bg-slate-900 border border-slate-800 rounded-2xl p-5"
          >
            <div className="flex items-start justify-between mb-4">
              <div className="w-10 h-10 bg-indigo-500/10 border border-indigo-500/20 rounded-xl flex items-center justify-center">
                <RiBuildingLine className="text-indigo-400 text-lg" />
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={b.status} />
                <button
                  type="button"
                  aria-label={`Edit ${b.name}`}
                  className="p-1.5 rounded-lg text-slate-600 hover:text-indigo-400 hover:bg-indigo-500/10 transition-colors"
                >
                  <RiEditLine />
                </button>
              </div>
            </div>
            <h3 className="font-bold text-white">{b.name}</h3>
            <p className="text-xs text-slate-500 flex items-center gap-1 mt-1">
              <RiMapPinLine /> {b.address}
            </p>

            <div className="mt-4 pt-4 border-t border-slate-800 grid grid-cols-2 gap-3">
              <div>
                <p className="text-xs text-slate-600">Manager</p>
                <p className="text-sm text-slate-300 font-medium">
                  {b.manager}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-600">Staff count</p>
                <p className="text-sm text-slate-300 font-medium">
                  {b.staff} members
                </p>
              </div>
              <div className="col-span-2">
                <p className="text-xs text-slate-600">Phone</p>
                <p className="text-sm text-slate-300 font-medium">{b.phone}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
