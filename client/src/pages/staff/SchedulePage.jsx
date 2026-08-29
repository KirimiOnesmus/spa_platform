import { useEffect, useState } from "react";
import Skeleton from "../../components/ui/Skeleton";
import { RiTimeLine, RiMapPinLine, RiCheckLine } from "react-icons/ri";
import { useSession } from "../../stores/session";
import StatusBadge from "../../components/ui/StatusBadge";

const SCHEDULE = [
  {
    id: "sc1",
    time: "09:00 – 10:00",
    customer: "Jane Doe",
    service: "Swedish Massage",
    room: "Room 2",
    status: "Confirmed",
  },
  {
    id: "sc2",
    time: "11:00 – 11:45",
    customer: "Mary Wanjiku",
    service: "Facial",
    room: "Room 1",
    status: "Confirmed",
  },
  {
    id: "sc3",
    time: "13:00 – 14:00",
    customer: "Ann Njeri",
    service: "Body Scrub",
    room: "Room 3",
    status: "Pending",
  },
  {
    id: "sc4",
    time: "15:00 – 15:30",
    customer: "Rose Kamau",
    service: "Manicure",
    room: "Nail Station",
    status: "Confirmed",
  },
];

export default function SchedulePage() {
  const [loading, setLoading] = useState(true);
    const { user } = useSession();
    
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
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400 mb-1">
          Staff Portal
        </p>
        <h1 className="text-xl font-bold text-white">My Schedule</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          {user?.name} ·{" "}
          {Array.isArray(user?.branchScope) ? user.branchScope[0] : "Westlands"}{" "}
          ·{" "}
          {new Date().toLocaleDateString("en-KE", {
            weekday: "long",
            day: "numeric",
            month: "long",
          })}
        </p>
      </div>

      <div className="space-y-3">
        {SCHEDULE.map((s, i) => (
          <div
            key={s.id}
            className={`bg-slate-900 border rounded-2xl p-5 transition-colors ${
              i === 0
                ? "border-indigo-500/30 bg-indigo-500/5"
                : "border-slate-800"
            }`}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    i === 0
                      ? "bg-indigo-500/20 border border-indigo-500/30"
                      : "bg-slate-800 border border-slate-700"
                  }`}
                >
                  <RiTimeLine
                    className={i === 0 ? "text-indigo-400" : "text-slate-500"}
                  />
                </div>
                <div>
                  <p className="text-xs font-mono font-semibold text-slate-400">
                    {s.time}
                  </p>
                  <p className="font-semibold text-white">{s.customer}</p>
                  <p className="text-sm text-slate-400">{s.service}</p>
                </div>
              </div>
              <div className="text-right">
                <StatusBadge status={s.status} />
                <p className="text-xs text-slate-600 mt-1.5 flex items-center gap-1 justify-end">
                  <RiMapPinLine /> {s.room}
                </p>
              </div>
            </div>

            {i === 0 && s.status === "Confirmed" && (
              <div className="mt-4 pt-4 border-t border-indigo-500/20">
                <button
                  type="button"
                  className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-[#fff] text-sm font-semibold rounded-xl transition-colors"
                >
                  <RiCheckLine /> Mark as Complete
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
