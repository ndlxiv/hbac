/**
 * First-load placeholder shaped like the real shell. Feels faster than a lone
 * spinner and avoids the jarring full-screen flash between the login card and
 * the app. Only shown when there is no cached payload (see App's
 * stale-while-revalidate fetch).
 */
function Bar({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse bg-slate-200 dark:bg-navy-700/70 ${className}`} />;
}

export function AppSkeleton() {
  return (
    <div
      className="flex h-screen overflow-hidden bg-slate-50 dark:bg-navy-950"
      role="status"
      aria-label="Đang tải…"
    >
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white p-4 dark:border-navy-800 dark:bg-navy-900 md:flex lg:w-64">
        <div className="mb-6 flex items-center gap-3">
          <Bar className="h-11 w-11 rounded-full" />
          <div className="flex-1 space-y-2">
            <Bar className="h-3 w-24 rounded" />
            <Bar className="h-2 w-20 rounded" />
          </div>
        </div>
        <div className="space-y-2">
          {[...Array(5)].map((_, i) => (
            <Bar key={i} className="h-11 w-full rounded-xl" />
          ))}
        </div>
        <div className="mt-auto">
          <Bar className="h-12 w-full rounded-xl" />
        </div>
      </aside>
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex items-center justify-between border-b border-slate-100 bg-white px-4 py-4 dark:border-navy-700 dark:bg-navy-900 md:px-8">
          <Bar className="h-6 w-40 rounded-md" />
          <Bar className="h-9 w-9 rounded-full md:hidden" />
        </header>
        <main className="flex-1 overflow-y-auto px-4 py-6 md:px-8">
          <div className="mx-auto w-full max-w-screen-2xl space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[...Array(3)].map((_, i) => (
                <Bar key={i} className="h-28 w-full rounded-2xl" />
              ))}
            </div>
            <Bar className="h-64 w-full rounded-2xl" />
          </div>
        </main>
      </div>
    </div>
  );
}
