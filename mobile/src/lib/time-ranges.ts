// NYC-timezone-aware bucketing for Explore. Ported verbatim from web
// lib/time-ranges.ts — all pure JS + Intl, no Node deps.

const NYC_TZ = 'America/New_York';

export type TimeRangeKey = 'this_week' | 'this_weekend' | 'next_week';
export type SectionKey = TimeRangeKey | 'later';

export const TIME_RANGE_OPTIONS: { value: TimeRangeKey; label: string }[] = [
  { value: 'this_week', label: 'This Week' },
  { value: 'this_weekend', label: 'This Weekend' },
  { value: 'next_week', label: 'Next Week' },
];

export const SECTION_LABELS: Record<SectionKey, string> = {
  this_week: 'This Week',
  this_weekend: 'This Weekend',
  next_week: 'Next Week',
  later: 'Later',
};

const SECTION_ORDER: SectionKey[] = ['this_week', 'this_weekend', 'next_week', 'later'];

function getNYCDateStr(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: NYC_TZ }).format(date);
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function dowOf(dateStr: string): number {
  // 0 = Sun … 6 = Sat, using noon UTC to sidestep DST edges
  return new Date(dateStr + 'T12:00:00Z').getUTCDay();
}

function nycMidnightUTC(dateStr: string): string {
  const noon = new Date(dateStr + 'T12:00:00Z');
  const tzLabel = new Intl.DateTimeFormat('en-US', {
    timeZone: NYC_TZ,
    timeZoneName: 'shortOffset',
  }).formatToParts(noon).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT-4';
  const offsetHours = parseInt(tzLabel.replace('GMT', '') || '-4');
  const utcHour = -offsetHours;
  return `${dateStr}T${String(utcHour).padStart(2, '0')}:00:00Z`;
}

export function isValidTimeRange(v: string): v is TimeRangeKey {
  return v === 'this_week' || v === 'this_weekend' || v === 'next_week';
}

export function getTimeRangeBounds(key: TimeRangeKey): { start: string; end: string } {
  const today = getNYCDateStr();
  const dow = dowOf(today);
  const daysToSunday = dow === 0 ? 0 : 7 - dow;

  if (key === 'this_week') {
    // Sunday special case: "through this Sunday" would collapse to today
    // only and duplicate Weekend. Roll forward to next Sunday so late-week
    // users still see a full week ahead.
    const daysAhead = dow === 0 ? 7 : daysToSunday;
    return { start: nycMidnightUTC(today), end: nycMidnightUTC(addDays(today, daysAhead + 1)) };
  }

  if (key === 'this_weekend') {
    // Next upcoming Sat+Sun. On Sunday we roll forward to *next* weekend
    // (option B) rather than showing today only, which would leave the
    // chip nearly empty by Sunday evening.
    const daysToSat = dow === 6 ? 0 : dow === 0 ? 6 : 6 - dow;
    const saturday = addDays(today, daysToSat);
    return { start: nycMidnightUTC(saturday), end: nycMidnightUTC(addDays(saturday, 2)) };
  }

  // next_week: next Monday through the following Sunday (end = Monday after)
  const nextMonday = addDays(today, daysToSunday + 1);
  return { start: nycMidnightUTC(nextMonday), end: nycMidnightUTC(addDays(nextMonday, 7)) };
}

// Custom From/To range (both 'YYYY-MM-DD') as NYC-local day bounds. Parsing
// the bare date with `new Date()` would treat it as UTC midnight, which is
// 8pm the previous evening in New York and leaks tomorrow-night events into
// a range that starts the day after.
export function getCustomRangeBounds(dateFrom: string, dateTo: string): { start: string; end: string } {
  const start = nycMidnightUTC(dateFrom);
  const endExclusive = new Date(nycMidnightUTC(addDays(dateTo, 1)));
  endExclusive.setUTCSeconds(endExclusive.getUTCSeconds() - 1);
  return { start, end: endExclusive.toISOString() };
}

export function getEventSection(eventDateStr: string): SectionKey {
  const today = getNYCDateStr();
  const eventNYC = getNYCDateStr(new Date(eventDateStr));
  const dow = dowOf(today);
  const daysToSunday = dow === 0 ? 0 : 7 - dow;
  const thisSunday = addDays(today, daysToSunday);
  const nextSunday = addDays(today, daysToSunday + 7);
  const eventDow = dowOf(eventNYC);

  if (eventNYC <= thisSunday) {
    return eventDow === 0 || eventDow === 6 ? 'this_weekend' : 'this_week';
  }
  if (eventNYC <= nextSunday) return 'next_week';
  return 'later';
}

export function groupEventsBySection<T extends { date: string }>(
  events: T[]
): Array<{ key: SectionKey; label: string; events: T[] }> {
  const groups = new Map<SectionKey, T[]>();
  for (const event of events) {
    const key = getEventSection(event.date);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(event);
  }
  return SECTION_ORDER
    .filter((k) => groups.has(k))
    .map((k) => ({ key: k, label: SECTION_LABELS[k], events: groups.get(k)! }));
}
