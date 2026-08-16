// Collapse recurring event rows (like an NYC.gov pool lap swim that syncs one
// row per date) down to a single "primary" instance per group, with the other
// instances captured as siblings.
//
// Strict key: (title || '') + '||' + (venue_name || ''). No time-of-day
// splitting for MVP — if two rows share title + venue they're treated as the
// same event regardless of hour. Callers get the earliest upcoming instance
// as primary; if none upcoming, the earliest overall wins.
//
// Applied client-side. Root cause fix (link recurring rows via series_id at
// sync time) is a separate v2 task.

type Dedupable = {
  id: string;
  title: string;
  venue_name: string | null;
  date: string; // ISO
};

export type Grouped<T extends Dedupable> = {
  primary: T;
  siblings: T[];
};

export function dedupByTitleVenue<T extends Dedupable>(events: T[]): Grouped<T>[] {
  const nowIso = new Date().toISOString();
  const groups = new Map<string, T[]>();
  for (const e of events) {
    const key = `${e.title}||${e.venue_name ?? ''}`;
    const list = groups.get(key);
    if (list) list.push(e);
    else groups.set(key, [e]);
  }

  const result: Grouped<T>[] = [];
  for (const list of groups.values()) {
    // Ascending by date so we can pick the earliest upcoming.
    list.sort((a, b) => a.date.localeCompare(b.date));
    const upcomingIdx = list.findIndex((e) => e.date >= nowIso);
    const primary = upcomingIdx >= 0 ? list[upcomingIdx] : list[0];
    const siblings = list.filter((e) => e.id !== primary.id);
    result.push({ primary, siblings });
  }

  // Preserve original chronological order of primaries so downstream section
  // grouping (This Week / Weekend / etc.) still bucketizes cleanly.
  result.sort((a, b) => a.primary.date.localeCompare(b.primary.date));
  return result;
}
