export type BarGroup = { name: string; count: number }

function BarRow({ name, count, max }: { name: string; count: number; max: number }) {
  const pct = Math.round((count / max) * 100)
  return (
    <div className="flex items-center gap-3">
      <span className="w-44 shrink-0 text-sm text-[#F2F2F5] truncate">{name}</span>
      <div className="flex-1 h-1.5 rounded-full bg-white/5 overflow-hidden">
        <div className="h-full rounded-full bg-brand/60" style={{ width: `${pct}%` }} />
      </div>
      <span className="w-6 shrink-0 text-right text-xs text-[#52525C]">{count}</span>
    </div>
  )
}

export default function InterestBarChart({
  title,
  groups,
  emptyText = 'Nothing yet.',
}: {
  title: string
  groups: BarGroup[]
  emptyText?: string
}) {
  const max = groups[0]?.count ?? 1
  return (
    <section className="space-y-4">
      <h2 className="text-xs font-semibold text-[#52525C] uppercase tracking-wider">{title}</h2>
      {groups.length === 0 ? (
        <p className="text-sm text-[#52525C]">{emptyText}</p>
      ) : (
        <div className="space-y-3">
          {groups.map(g => (
            <BarRow key={g.name} name={g.name} count={g.count} max={max} />
          ))}
        </div>
      )}
    </section>
  )
}
