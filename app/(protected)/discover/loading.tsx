export default function DiscoverLoading() {
  return (
    <main className="max-w-5xl mx-auto px-6 py-8">
      <div className="flex items-center justify-between mb-6">
        <div className="h-7 w-24 rounded-lg bg-white/5 animate-pulse" />
        <div className="h-8 w-24 rounded-lg bg-white/5 animate-pulse" />
      </div>
      <div className="space-y-2 mb-6">
        <div className="flex gap-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-8 w-24 rounded-full bg-white/5 animate-pulse shrink-0" />
          ))}
        </div>
        <div className="flex gap-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-8 w-32 rounded-full bg-white/5 animate-pulse shrink-0" />
          ))}
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="rounded-2xl bg-[#131316] border border-white/8 overflow-hidden">
            <div className="h-48 bg-white/5 animate-pulse" />
            <div className="p-4 space-y-3">
              <div className="h-3 w-32 rounded bg-white/5 animate-pulse" />
              <div className="h-5 w-4/5 rounded bg-white/5 animate-pulse" />
              <div className="h-3 w-24 rounded bg-white/5 animate-pulse" />
              <div className="flex gap-2 mt-4">
                <div className="flex-1 h-9 rounded-xl bg-white/5 animate-pulse" />
                <div className="flex-1 h-9 rounded-xl bg-white/5 animate-pulse" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </main>
  )
}
