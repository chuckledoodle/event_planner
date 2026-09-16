// Time-of-day buckets for the Discover filter. Clock time is New York local
// so a 7pm show buckets as Evening for a user checking from any timezone.
// Ingest drops events with no known start time (PR #15), so every row's
// clock time is real and there is no "unknown" bucket.
//
// Three buckets (2026-09-15, Chuck): Morning 4am–noon, Afternoon noon
// through a 5:59pm start, Evening 6pm–4am (wraps past midnight).

const NYC_TZ = 'America/New_York';

export type TimeOfDayKey = 'morning' | 'afternoon' | 'evening';

export const TIME_OF_DAY_OPTIONS: { value: TimeOfDayKey; label: string }[] = [
  { value: 'morning', label: 'Morning' },
  { value: 'afternoon', label: 'Afternoon' },
  { value: 'evening', label: 'Evening' },
];

// [start, end) ranges in minutes after midnight, NY local time. A bucket
// may span midnight, so it is a list of ranges.
const MIN = (h: number, m = 0) => h * 60 + m;
const BOUNDS: Record<TimeOfDayKey, [number, number][]> = {
  morning: [[MIN(4), MIN(12)]],
  afternoon: [[MIN(12), MIN(18)]],
  evening: [[MIN(18), MIN(24)], [MIN(0), MIN(4)]], // 6pm through 3:59am
};

const clockFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: NYC_TZ, hour: 'numeric', minute: 'numeric', hourCycle: 'h23',
});

export function nycMinutes(iso: string): number {
  const parts = clockFmt.formatToParts(new Date(iso));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return get('hour') * 60 + get('minute');
}

function inBucket(minutes: number, key: TimeOfDayKey): boolean {
  return BOUNDS[key].some(([start, end]) => minutes >= start && minutes < end);
}

export function matchesTimeOfDay(iso: string, key: TimeOfDayKey): boolean {
  return inBucket(nycMinutes(iso), key);
}

// Multi-select: an empty set means "Any" (no filter), like the category set.
export function matchesAnyTimeOfDay(iso: string, keys: ReadonlySet<TimeOfDayKey>): boolean {
  if (keys.size === 0) return true;
  const m = nycMinutes(iso);
  for (const key of keys) if (inBucket(m, key)) return true;
  return false;
}
