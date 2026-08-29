import { useEffect, useState } from "react";
import Skeleton from "../components/ui/Skeleton";
import { RiToolsLine } from "react-icons/ri";
import { useLocation } from "react-router-dom";

export default function PlaceholderPage() {
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 400);
    return () => clearTimeout(t);
  }, []);
  if (loading) {
    return (
      <div className="p-6 space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }
  const { pathname } = useLocation();
  const seg = pathname.split("/").filter(Boolean);
  const name =
    seg[seg.length - 1]
      ?.replace(/-/g, " ")
      ?.replace(/\b\w/g, (c) => c.toUpperCase()) ?? "Page";

  return (
    <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
      <div className="w-14 h-14 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center">
        <RiToolsLine className="text-2xl text-slate-700" />
      </div>
      <div>
        <h2 className="font-bold text-slate-300">{name}</h2>
        <p className="text-sm text-slate-600 mt-1 max-w-xs">
          This module is included in the build plan. Wire it to your API and
          replace this placeholder with the module's feature components.
        </p>
      </div>
      <div className="text-xs font-mono text-slate-700 bg-slate-900 border border-slate-800 px-3 py-2 rounded-lg">
        {pathname}
      </div>
    </div>
  );
}
