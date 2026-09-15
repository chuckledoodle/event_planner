// Time-of-day buckets for the Discover filter. Hour is New York local so a
// 7pm show buckets as Evening for a user checking from any timezone.
// Ingest drops events with no known start time (PR #15), so every row's
// clock time is real and there is no "unknown" bucket.

const NYC_TZ = 'America/New_York';

export type TimeOfDayKey = 'morning' | 'afternoon' | 'evening' | 'late';

export const TIME_OF_DAY_OPTIONS: { value: TimeOfDayKey; label: string }[] = [
  { value: 'morning', label: 'Morning' },
  { value: 'afternoon', label: 'Afternoon' },
  { value: 'evening', label: 'Evening' },
  { value: 'late', label: 'Late' },
];

// [startHour, endHour) in NY local time.
const BOUNDS: Record<TimeOfDayKey, [number, number]> = {
  morning: [0, 12],
  afternoon: [12, 17],
  evening: [17, 21],
  late: [21, 24],
};

const hourFmt = new Intl.DateTimeFormat('en-US', { timeZone: NYC_TZ, hour: 'numeric', hourCycle: 'h23' });

export function nycHour(iso: string): number {
  return Number(hourFmt.formatToParts(new Date(iso)).find((p) => p.type === 'hour')?.value ?? 0);
}

export function matchesTimeOfDay(iso: string, key: TimeOfDayKey): boolean {
  const h = nycHour(iso);
  const [start, end] = BOUNDS[key];
  return h >= start && h < end;
}
