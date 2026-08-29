import { useEffect, useState } from "react";
import Skeleton from "../../components/ui/Skeleton";

import { RiCalendarLine, RiTimeLine } from "react-icons/ri";
import { TableShell, Table } from "../../components/ui/DataTable";
import StatusBadge from "../../components/ui/StatusBadge";
import { EmptyState } from "../../components/ui/States";

const APPOINTMENTS = [
  {
    id: "APT-1023",
    time: "09:00",
    customer: "Jane Doe",
    service: "Swedish Massage",
    staff: "Mary A.",
    branch: "Westlands",
    duration: "60 min",
    status: "Confirmed",
  },
  {
    id: "APT-1024",
    time: "10:30",
    customer: "Mary Wanjiku",
    service: "Facial",
    staff: "Ann N.",
    branch: "Westlands",
    duration: "45 min",
    status: "Pending",
  },
  {
    id: "APT-1025",
    time: "12:00",
    customer: "Ann Njeri",
    service: "Body Scrub",
    staff: "Grace W.",
    branch: "Nairobi CBD",
    duration: "60 min",
    status: "Confirmed",
  },
  {
    id: "APT-1026",
    time: "14:00",
    customer: "Rose Kamau",
    service: "Hair Treatment",
    staff: "Lucy K.",
    branch: "Thika Road",
    duration: "90 min",
    status: "Confirmed",
  },
  {
    id: "APT-1027",
    time: "15:30",
    customer: "Faith Mwangi",
    service: "Manicure",
    staff: "Diana O.",
    branch: "Westlands",
    duration: "30 min",
    status: "Cancelled",
  },
];

const COLS = [
  {
    key: "id",
    label: "Ref",
    render: (r) => (
      <span className="font-mono text-xs text-slate-500">{r.id}</span>
    ),
  },
  {
    key: "time",
    label: "Time",
    render: (r) => (
      <div className="flex items-center gap-1.5 text-slate-300">
        <RiTimeLine className="text-slate-600" />
        <span className="font-mono text-sm">{r.time}</span>
      </div>
    ),
  },
  {
    key: "customer",
    label: "Customer",
    render: (r) => (
      <span className="font-medium text-slate-200">{r.customer}</span>
    ),
  },
  { key: "service", label: "Service" },
  { key: "staff", label: "Staff" },
  { key: "branch", label: "Branch" },
  {
    key: "duration",
    label: "Duration",
    render: (r) => <span className="text-slate-500">{r.duration}</span>,
  },
  {
    key: "status",
    label: "Status",
    render: (r) => <StatusBadge status={r.status} />,
  },
];

const VIEWS = ["Day", "Week", "Month"];

export default function AppointmentsPage() {
  const [loading, setLoading] = useState(true);
    const [view, setView] = useState("Day");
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


  const filtered = APPOINTMENTS.filter(
    (a) =>
      a.customer.toLowerCase().includes(search.toLowerCase()) ||
      a.service.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Appointments</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {new Date().toLocaleDateString("en-KE", {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </p>
        </div>
        {/* View switcher */}
        <div className="flex items-center bg-slate-800 rounded-xl p-1 gap-1">
          {VIEWS.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                view === v
                  ? "bg-indigo-600 text-[#fff]"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {v}
            </button>
          ))}
        </div>
      </div>

      <TableShell search={search} onSearch={setSearch}>
        {filtered.length === 0 ? (
          <EmptyState icon={RiCalendarLine} title="No appointments found." />
        ) : (
          <Table cols={COLS} rows={filtered} />
        )}
      </TableShell>
    </div>
  );
}
