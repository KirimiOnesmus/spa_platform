import { useEffect, useState } from "react";
import Skeleton from "../../components/ui/Skeleton";
import {
  RiBarChartLine,
  RiMoneyDollarCircleLine,
  RiCalendarLine,
  RiShoppingCartLine,
  RiUserLine,
} from "react-icons/ri";

// TODO: Install recharts — npm install recharts
// Then replace placeholder with:
// import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts'

const REVENUE_DATA = [
  { month: "Mar", revenue: 62000 },
  { month: "Apr", revenue: 71000 },
  { month: "May", revenue: 68000 },
  { month: "Jun", revenue: 79000 },
  { month: "Jul", revenue: 83000 },
  { month: "Aug", revenue: 84500 },
];

const TOP_SERVICES = [
  { name: "Swedish Massage", bookings: 89, revenue: 267000 },
  { name: "Facial Treatment", bookings: 72, revenue: 180000 },
  { name: "Deep Tissue Massage", bookings: 54, revenue: 243000 },
  { name: "Body Scrub", bookings: 41, revenue: 164000 },
  { name: "Manicure", bookings: 38, revenue: 45600 },
];

function ChartPlaceholder({ label }) {
  return (
    <div className="h-44 flex items-center justify-center border-2 border-dashed border-slate-700 rounded-xl">
      <div className="text-center">
        <RiBarChartLine className="text-3xl text-slate-700 mx-auto mb-2" />
        <p className="text-xs text-slate-700">
          Install <code className="font-mono">recharts</code> to render {label}
        </p>
      </div>
    </div>
  );
}

const STAT_CARDS = [
  {
    label: "Total Revenue",
    value: "KES 447,500",
    sub: "Last 6 months",
    icon: RiMoneyDollarCircleLine,
    color: "text-emerald-400",
    bg: "bg-emerald-500/10 border-emerald-500/20",
  },
  {
    label: "Appointments",
    value: "294",
    sub: "Last 6 months",
    icon: RiCalendarLine,
    color: "text-indigo-400",
    bg: "bg-indigo-500/10 border-indigo-500/20",
  },
  {
    label: "Orders",
    value: "138",
    sub: "Last 6 months",
    icon: RiShoppingCartLine,
    color: "text-violet-400",
    bg: "bg-violet-500/10 border-violet-500/20",
  },
  {
    label: "New Customers",
    value: "76",
    sub: "Last 6 months",
    icon: RiUserLine,
    color: "text-amber-400",
    bg: "bg-amber-500/10 border-amber-500/20",
  },
];

export default function AnalyticsPage() {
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
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Analytics</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Business performance overview
        </p>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {STAT_CARDS.map((s) => (
          <div
            key={s.label}
            className={`bg-slate-900 border rounded-2xl p-4 ${s.bg}`}
          >
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center mb-3 bg-slate-800`}
            >
              <s.icon className={`text-lg ${s.color}`} />
            </div>
            <p className="text-xl font-bold text-white">{s.value}</p>
            <p className="text-xs text-slate-500 mt-0.5">{s.label}</p>
            <p className="text-xs text-slate-600 mt-0.5">{s.sub}</p>
          </div>
        ))}
      </div>

      {/* Revenue trend */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
        <h2 className="font-semibold text-white mb-1">Revenue Trend</h2>
        <p className="text-xs text-slate-500 mb-4">Monthly revenue (KES)</p>

        {/* Revenue table as fallback while recharts is not installed */}
        <div className="space-y-2 mb-4">
          {REVENUE_DATA.map((d) => {
            const pct = Math.round((d.revenue / 90000) * 100);
            return (
              <div key={d.month} className="flex items-center gap-3">
                <span className="text-xs text-slate-500 w-8">{d.month}</span>
                <div className="flex-1 bg-slate-800 rounded-full h-5 overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 rounded-full flex items-center justify-end pr-2 transition-all"
                    style={{ width: `${pct}%` }}
                  >
                    <span className="text-xs text-white font-mono font-medium">
                      {(d.revenue / 1000).toFixed(0)}k
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        {/* Uncomment once recharts is installed:
        <ChartPlaceholder label="revenue line chart" /> */}
      </div>

      {/* Top services */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800">
          <h2 className="font-semibold text-white">Top Services</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            By booking volume, last 6 months
          </p>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-800">
              <th className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-widest text-slate-600">
                Service
              </th>
              <th className="text-right px-5 py-3 text-xs font-semibold uppercase tracking-widest text-slate-600">
                Bookings
              </th>
              <th className="text-right px-5 py-3 text-xs font-semibold uppercase tracking-widest text-slate-600">
                Revenue
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {TOP_SERVICES.map((s, i) => (
              <tr
                key={s.name}
                className="hover:bg-slate-800/40 transition-colors"
              >
                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono text-slate-600 w-4">
                      {i + 1}
                    </span>
                    <span className="text-slate-200 font-medium">{s.name}</span>
                  </div>
                </td>
                <td className="px-5 py-3.5 text-right text-slate-400">
                  {s.bookings}
                </td>
                <td className="px-5 py-3.5 text-right text-emerald-400 font-medium">
                  KES {s.revenue.toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
