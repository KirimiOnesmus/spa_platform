import Skeleton from '../../components/ui/Skeleton'

export default function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
      {/* Hero */}
      <div className="grid lg:grid-cols-[1fr_auto] gap-5 items-stretch">
        <div className="min-w-0 space-y-3 py-1">
          <Skeleton className="h-3 w-32" />
          <Skeleton className="h-8 w-64 max-w-full" />
          <Skeleton className="h-4 w-72 max-w-full" />
          <div className="flex items-center gap-4 pt-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-7 w-24" rounded="rounded-full" />
          </div>
        </div>
        <Skeleton className="w-full lg:w-64 h-40" rounded="rounded-3xl" />
      </div>

      {/* Stat strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="bg-slate-800/40 border border-slate-700/40 rounded-2xl p-5 flex items-center gap-4">
            <Skeleton className="w-11 h-11 shrink-0" rounded="rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-5 w-16" />
            </div>
          </div>
        ))}
      </div>

      {/* Main grid */}
      <div className="grid lg:grid-cols-5 gap-5">
        <div className="lg:col-span-3 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800">
            <Skeleton className="h-4 w-40" />
          </div>
          <div className="divide-y divide-slate-800">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 px-5 py-4">
                <Skeleton className="h-3 w-10 shrink-0" />
                <div className="flex-1 min-w-0 space-y-2">
                  <Skeleton className="h-3.5 w-32" />
                  <Skeleton className="h-3 w-40" />
                </div>
                <Skeleton className="h-5 w-20" rounded="rounded-full" />
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-2 space-y-5">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800">
              <Skeleton className="h-4 w-32" />
            </div>
            <div className="divide-y divide-slate-800">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="px-5 py-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-3 w-16" />
                    <Skeleton className="h-5 w-16" rounded="rounded-full" />
                  </div>
                  <Skeleton className="h-3.5 w-28" />
                </div>
              ))}
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex items-center gap-4">
            <Skeleton className="w-14 h-14 shrink-0" rounded="rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-4 w-32" />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
