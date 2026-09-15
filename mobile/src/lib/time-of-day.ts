// Time-of-day buckets for the Discover filter. Clock time is New York local
// so a 7pm show buckets as Evening for a user checking from any timezone.
// Ingest drops events with no known start time (PR #15), so every row's
// clock time is real and there is no "unknown" bucket.
//
// Three buckets (2026-09-15, Chuck): "Late" folded into Evening, and
// Afternoon runs through a 5:30pm start inclusive.

const NYC_TZ = 'America/New_York';

export type TimeOfDayKey = 'morning' | 'afternoon' | 'evening';

export const TIME_OF_DAY_OPTIONS: { value: TimeOfDayKey; label: string }[] = [
  { value: 'morning', label: 'Morning' },
  { value: 'afternoon', label: 'Afternoon' },
  { value: 'evening', label: 'Evening' },
];

// [start, end) in minutes after midnight, NY local time.
const MIN = (h: number, m = 0) => h * 60 + m;
const BOUNDS: Record<TimeOfDayKey, [number, number]> = {
  morning: [MIN(0), MIN(12)],
  afternoon: [MIN(12), MIN(17, 31)],   // a 5:30pm start is still Afternoon
  evening: [MIN(17, 31), MIN(24)],
};

const clockFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: NYC_TZ, hour: 'numeric', minute: 'numeric', hourCycle: 'h23',
});

export function nycMinutes(iso: string): number {
  const parts = clockFmt.formatToParts(new Date(iso));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return get('hour') * 60 + get('minute');
}

export function matchesTimeOfDay(iso: string, key: TimeOfDayKey): boolean {
  const m = nycMinutes(iso);
  const [start, end] = BOUNDS[key];
  return m >= start && m < end;
}
