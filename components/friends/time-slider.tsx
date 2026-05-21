'use client'
import { useMemo } from 'react'

type Props = {
  value: number
  onChange: (week: number) => void
  totalWeeks?: number
}

function weekLabel(weekIndex: number): string {
  const start = new Date()
  start.setDate(start.getDate() - start.getDay() + weekIndex * 7)
  start.setHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setDate(end.getDate() + 6)
  const fmt = (d: Date) =>
    d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  return `${fmt(start)} – ${fmt(end)}`
}

export default function TimeSlider({ value, onChange, totalWeeks = 9 }: Props) {
  const label = useMemo(() => weekLabel(value), [value])

  return (
    <div className="flex items-center gap-3">
      <span className="text-[11px] font-medium text-[#52525C] uppercase tracking-wide shrink-0">Week</span>
      <input
        type="range"
        min={0}
        max={totalWeeks - 1}
        step={1}
        value={value}
        onChange={e => onChange(parseInt(e.target.value))}
        className="flex-1 accent-brand h-1 cursor-pointer"
      />
      <span className="text-xs font-medium text-[#F2F2F5] min-w-[120px] text-right">{label}</span>
    </div>
  )
}
