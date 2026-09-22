// Discover feed loader.
//
// Discover surfaces events the user's social graph is NOT attending —
// anything friends/FOFs are going or interested in shows up on the Atlas
// map instead. This keeps Discover focused on genuinely new events for the
// user to explore.
//
// Returns a single "recommended" section. Scoring blends personal signals
// (category/neighborhood match with past interests) with popularity signals
// (RSVP count, cover image, recency) so the section is populated even for
// brand-new users with no history — "Recommended" degrades gracefully into
// "Popular" without a UX seam.
// Category filter is server-side via events.category (populated at ingest
// by classifyEvent). Past-interest scoring reads the persisted category
// too; classifyEvent is only used as a fallback for rows that somehow
// arrive with category=null.

import { supabase } from './supabase';
import { classifyEvent, type EventCategory } from './event-categories';
import { getCustomRangeBounds, getTimeRangeBounds, type TimeRangeKey } from './time-ranges';
import { matchesAnyTimeOfDay, type TimeOfDayKey } from './time-of-day';
import { FRIENDS_VALUE, MY_EVENTS_VALUE } from './sources';

export type ExploreEvent = {
  id: string;
  title: string;
  date: string;
  venue_name: string | null;
  street_address: string | null;
  neighborhood: string | null;
  latitude: number | null;
  longitude: number | null;
  external_url: string | null;
  cover_image_url: string | null;
  source: string;
  created_by: string | null;
  admission_type: 'walk_in' | 'reserve' | 'ticket_paid' | 'pwyw' | 'door' | null;
  category: EventCategory | null;
  creator: { id: string; name: string; profile_photo_url: string | null } | null;
  series: { id: string; name: string; cadence: string | null } | null;
};

export type ExploreFilters = {
  neighborhoods: string[];
  venues: string[];
  sources: string[];
  timeRange: TimeRangeKey | 'custom' | '';
  dateFrom?: string;
  dateTo?: string;
  // NY-local hour buckets (any of), applied client-side per occurrence
  // (before series grouping) so a weekly series only survives on dates that
  // match. Empty or absent = no filter.
  timeOfDay?: ReadonlySet<TimeOfDayKey>;
  categories?: Set<EventCategory>;
  // Free-text search across title + venue. When non-empty, expands the time
  // horizon to next 6 months regardless of the timeRange setting — searching
  // signals intentional discovery, so we cast a wider net.
  search?: string;
};

export type FeedSeries = {
  id: string;
  name: string;
  cadence: string | null;
  venue_name: string | null;
  source: string;
  category: EventCategory | null;
};

// Grouped feed unit. Solo events render as one card; multi-occurrence
// series collapse into one summary card that opens all occurrences in
// a dedicated sheet. Discover uses this for the list view; the map view
// keeps working off `recommended` (flat) since pins are per-occurrence.
export type FeedItem =
  | { kind: 'event'; event: ExploreEvent }
  | { kind: 'series'; series: FeedSeries; occurrences: ExploreEvent[] };

export type ExploreFeed = {
  recommended: ExploreEvent[];
  items: FeedItem[];
  interestByEventId: Record<string, 'going' | 'interested'>;
};

// Session-cached data that DOESN'T change when the user tweaks filters —
// friend-graph event exclusions + the user's past-interest signals used
// for recommendation scoring. Fetching these separately (and only when
// the underlying data actually changes, via refreshKey) shaves the bulk
// of the latency off chip / search interactions.
export type FeedCache = {
  networkEventIds: string[];
  myCategories: Set<EventCategory>;
  myNeighborhoods: Set<string>;
  // Every RSVP of mine, by event id. Read here instead of re-queried per
  // filter change (2026-09-22: a category tap ran three network stages in
  // a row; this removes one). Discover patches it in place on an RSVP.
  myInterests: Record<string, 'going' | 'interested'>;
};

export async function loadFeedCache(userId: string): Promise<FeedCache> {
  const [networkEventIds, past] = await Promise.all([
    getNetworkAttendedEventIds(),
    loadPastInterests(userId),
  ]);
  // Fresh cache = fresh counts too (a refreshKey bump means something changed).
  rsvpCountCache.clear();
  return { networkEventIds, myCategories: past.categories, myNeighborhoods: past.neighborhoods, myInterests: past.interests };
}

async function loadPastInterests(userId: string) {
  const { data } = await supabase
    .from('event_interests')
    .select('event_id, status, event:events(title, venue_name, source, neighborhood, category)')
    .eq('user_id', userId);
  type Row = {
    event_id: string;
    status: 'going' | 'interested';
    event: { title: string; venue_name: string | null; source: string | null; neighborhood: string | null; category: EventCategory | null } | null;
  };
  const categories = new Set<EventCategory>();
  const neighborhoods = new Set<string>();
  const interests: Record<string, 'going' | 'interested'> = {};
  for (const r of ((data ?? []) as unknown as Row[])) {
    interests[r.event_id] = r.status;
    if (!r.event) continue;
    categories.add(
      r.event.category ?? classifyEvent({ title: r.event.title, venueName: r.event.venue_name, source: r.event.source }),
    );
    if (r.event.neighborhood) neighborhoods.add(r.event.neighborhood);
  }
  return { categories, neighborhoods, interests };
}

const SELECT = '*, creator:users!created_by(id,name,profile_photo_url), series(id,name,cadence)';

// PostgREST caps URL length ~8KB; chunk large IN() lists to stay safe.
const CHUNK = 100;

const SEARCH_HORIZON_MS = 6 * 30 * 24 * 60 * 60 * 1000; // ~6 months

export async function loadExploreFeed(userId: string, filters: ExploreFilters, cache?: FeedCache): Promise<ExploreFeed> {
  const { neighborhoods, venues, sources, timeRange, dateFrom, dateTo, timeOfDay, categories, search } = filters;
  const isMyEvents = sources.includes(MY_EVENTS_VALUE);
  const isFriendsCreated = sources.includes(FRIENDS_VALUE);
  const searchTrimmed = search?.trim() ?? '';
  const isSearching = searchTrimmed.length > 0;

  // Reads go through upcoming_events, so "from now" is the view's job; only
  // an explicit range (week, weekend, custom) adds a start bound.
  const dateBounds: { start: string | null; end: string | null } = isSearching
    ? { start: null, end: new Date(Date.now() + SEARCH_HORIZON_MS).toISOString() }
    : timeRange === 'this_week' || timeRange === 'this_weekend' || timeRange === 'next_week'
      ? getTimeRangeBounds(timeRange)
      : timeRange === 'custom' && dateFrom && dateTo && dateFrom <= dateTo
        ? (getCustomRangeBounds(dateFrom, dateTo) as { start: string; end: string | null })
        : { start: null, end: null };

  // Events any friend/FOF is attending — we exclude these from Discover
  // (they surface on Atlas). Uses the session cache if provided so we
  // don't re-run this expensive chunked query on every filter change.
  const networkEventIds = cache?.networkEventIds ?? await getNetworkAttendedEventIds();

  let events: ExploreEvent[] = [];

  const categoryList = categories ? Array.from(categories) : [];

  if (isMyEvents) {
    let query = supabase
      .from('upcoming_events')
      .select(SELECT)
      .eq('created_by', userId)
      // Lifecycle: swept-away or cancelled feed rows never surface here.
      .is('hidden_at', null)
      .is('cancelled_at', null)
      .order('date', { ascending: true })
      .limit(75);
    if (dateBounds.start) query = query.gte('date', dateBounds.start);
    if (dateBounds.end) query = query.lte('date', dateBounds.end);
    if (neighborhoods.length > 0) query = query.in('neighborhood', neighborhoods);
    if (venues.length > 0) query = query.in('venue_name', venues);
    if (categoryList.length > 0) query = query.in('category', categoryList);
    const { data } = await query;
    events = (data ?? []) as unknown as ExploreEvent[];
  } else if (isFriendsCreated) {
    const creatorIds = await getFriendAndFofIds();
    if (creatorIds.length > 0) {
      let query = supabase
        .from('upcoming_events')
        .select(SELECT)
        .in('created_by', creatorIds)
        .is('hidden_at', null)
        .is('cancelled_at', null)
        .order('date', { ascending: true })
        .limit(75);
      if (dateBounds.start) query = query.gte('date', dateBounds.start);
      if (dateBounds.end) query = query.lte('date', dateBounds.end);
      if (neighborhoods.length > 0) query = query.in('neighborhood', neighborhoods);
      if (venues.length > 0) query = query.in('venue_name', venues);
      if (categoryList.length > 0) query = query.in('category', categoryList);
      const { data } = await query;
      events = (data ?? []) as unknown as ExploreEvent[];
    }
  } else {
    let query = supabase
      .from('upcoming_events')
      .select(SELECT)
      // Lifecycle: swept-away or cancelled feed rows never surface here.
      .is('hidden_at', null)
      .is('cancelled_at', null)
      .order('date', { ascending: true })
      .limit(300);
    if (dateBounds.start) query = query.gte('date', dateBounds.start);
    if (dateBounds.end) query = query.lte('date', dateBounds.end);
    if (neighborhoods.length > 0) query = query.in('neighborhood', neighborhoods);
    if (venues.length > 0) query = query.in('venue_name', venues);
    if (sources.length > 0) query = query.in('source', sources);
    if (categoryList.length > 0) query = query.in('category', categoryList);
    if (isSearching) {
      // ILIKE on title OR venue. `.or()` here uses PostgREST's or-filter
      // syntax; both sides escape percent-signs so users can't inject.
      const q = searchTrimmed.replace(/[%_]/g, '');
      query = query.or(`title.ilike.%${q}%,venue_name.ilike.%${q}%`);
    }
    // Exclude nyc_gov events with no neighborhood (unmappable).
    query = query.or('source.neq.nyc_gov,neighborhood.not.is.null');
    const { data } = await query;
    events = (data ?? []) as unknown as ExploreEvent[];
  }

  // Network exclusion stays client-side (the id list is user-specific and
  // large; a PostgREST `not.in` would blow past URL limits).
  const networkSet = new Set(networkEventIds);
  events = events.filter((e) => !networkSet.has(e.id));

  const eventIds = events.map((e) => e.id);
  if (eventIds.length === 0) {
    return { recommended: [], items: [], interestByEventId: {} };
  }

  const interestByEventId = cache
    ? pickInterests(cache.myInterests, eventIds)
    : await loadInterestMap(userId, eventIds);
  // Browse hides what you've acted on; a typed search finds everything.
  // Otherwise "Chelsea Flea" typed after an RSVP would come back empty and
  // read as the app having lost it (2026-09-13).
  const ranked = await computeRecommended(events, interestByEventId, eventIds, cache?.myCategories, cache?.myNeighborhoods, {
    excludeRsvpd: !isSearching,
  });
  const recommended = timeOfDay?.size ? ranked.filter((e) => matchesAnyTimeOfDay(e.date, timeOfDay)) : ranked;
  let items = groupIntoFeedItems(recommended);
  // Several categories picked: take turns between them so the grid reads
  // as a mix, not one category's run followed by the next (2026-09-22).
  if (categoryList.length > 1) items = interleaveByCategory(items);

  // A series follows the same rule as a single event: once any of its dates
  // carries your RSVP it leaves the browse grid (My Plans → the sheet's date
  // chips is the way back to its other dates). Computed from the full fetch,
  // since the RSVP'd occurrence itself is already gone from `recommended`.
  if (!isSearching) {
    const rsvpdSeriesKeys = new Set<string>();
    for (const e of events) {
      if (!interestByEventId[e.id]) continue;
      rsvpdSeriesKeys.add(e.series?.id ?? `heuristic:${e.title}||${e.venue_name ?? ''}`);
    }
    items = items.filter((item) => item.kind !== 'series' || !rsvpdSeriesKeys.has(item.series.id));
  }

  return { recommended, items, interestByEventId };
}

function pickInterests(all: Record<string, 'going' | 'interested'>, eventIds: string[]) {
  const map: Record<string, 'going' | 'interested'> = {};
  for (const id of eventIds) if (all[id]) map[id] = all[id];
  return map;
}

function itemCategory(item: FeedItem): EventCategory {
  if (item.kind === 'series') {
    return item.series.category
      ?? classifyEvent({ title: item.series.name, venueName: item.series.venue_name, source: item.series.source });
  }
  const e = item.event;
  return e.category ?? classifyEvent({ title: e.title, venueName: e.venue_name, source: e.source });
}

// Round-robin across categories in the order each first appears, keeping
// each category's own ranking. [a1 a2 a3 b1 b2] -> [a1 b1 a2 b2 a3].
function interleaveByCategory(items: FeedItem[]): FeedItem[] {
  const buckets = new Map<EventCategory, FeedItem[]>();
  for (const item of items) {
    const cat = itemCategory(item);
    const list = buckets.get(cat);
    if (list) list.push(item);
    else buckets.set(cat, [item]);
  }
  const queues = [...buckets.values()];
  const out: FeedItem[] = [];
  for (let i = 0; out.length < items.length; i++) {
    const q = queues[i % queues.length];
    if (i / queues.length < q.length) out.push(q[Math.floor(i / queues.length)]);
  }
  return out;
}

// Groups the ranked event list into feed items. Two grouping passes:
//   1. Real series_id (Atlas, web-created user series) — authoritative link.
//   2. Heuristic title+venue for events without series_id — catches recurring
//      NYC.gov / Ticketmaster events (weekly lap swim, ongoing shows) that
//      don't come through with a series link.
// Preserves recommendation order: a group appears at the position of its
// highest-ranked occurrence. Within a group, occurrences sort chronologically
// so the series sheet lists them in date order.
function groupIntoFeedItems(events: ExploreEvent[]): FeedItem[] {
  const bySeriesId: Record<string, ExploreEvent[]> = {};
  const byTitleVenue: Record<string, ExploreEvent[]> = {};
  for (const e of events) {
    const sid = e.series?.id;
    if (sid) {
      (bySeriesId[sid] ??= []).push(e);
    } else {
      const key = `${e.title}||${e.venue_name ?? ''}`;
      (byTitleVenue[key] ??= []).push(e);
    }
  }

  const emittedSeriesId = new Set<string>();
  const emittedHeuristic = new Set<string>();
  const items: FeedItem[] = [];

  for (const e of events) {
    const sid = e.series?.id;

    if (sid) {
      if (emittedSeriesId.has(sid)) continue;
      emittedSeriesId.add(sid);
      const occurrences = bySeriesId[sid].slice().sort((a, b) => a.date.localeCompare(b.date));
      items.push({
        kind: 'series',
        series: {
          id: sid,
          name: e.series!.name,
          cadence: e.series!.cadence,
          venue_name: e.venue_name,
          source: e.source,
          category: e.category,
        },
        occurrences,
      });
      continue;
    }

    const key = `${e.title}||${e.venue_name ?? ''}`;
    const bucket = byTitleVenue[key];
    if (bucket && bucket.length >= 2) {
      if (emittedHeuristic.has(key)) continue;
      emittedHeuristic.add(key);
      const occurrences = bucket.slice().sort((a, b) => a.date.localeCompare(b.date));
      items.push({
        kind: 'series',
        series: {
          // Synthetic id — namespaced so it can't collide with a real series
          // UUID. Only used as a React key / opaque handle by the sheet.
          id: `heuristic:${key}`,
          name: e.title,
          cadence: null,
          venue_name: e.venue_name,
          source: e.source,
          category: e.category,
        },
        occurrences,
      });
      continue;
    }

    items.push({ kind: 'event', event: e });
  }

  return items;
}

// All event IDs any friend or FOF is Going / Interested to. Chunks are
// dispatched in parallel (was sequential; big win for large networks).
async function getNetworkAttendedEventIds(): Promise<string[]> {
  const { data: relations } = await supabase.rpc('get_friend_and_fof_user_ids');
  const userIds = ((relations as { user_id: string }[] | null) ?? []).map((r) => r.user_id);
  if (userIds.length === 0) return [];
  const chunks: PromiseLike<{ event_id: string }[]>[] = [];
  for (let i = 0; i < userIds.length; i += CHUNK) {
    const chunk = userIds.slice(i, i + CHUNK);
    chunks.push(
      supabase
        .from('event_interests')
        .select('event_id')
        .in('user_id', chunk)
        .then(({ data }) => (data ?? []) as { event_id: string }[]),
    );
  }
  const results = await Promise.all(chunks);
  const collected: string[] = [];
  for (const rows of results) for (const row of rows) collected.push(row.event_id);
  return collected;
}

async function getFriendAndFofIds(): Promise<string[]> {
  const { data } = await supabase.rpc('get_friend_and_fof_user_ids');
  return ((data as { user_id: string }[] | null) ?? []).map((r) => r.user_id);
}

async function loadInterestMap(userId: string, eventIds: string[]): Promise<Record<string, 'going' | 'interested'>> {
  const chunks: PromiseLike<{ event_id: string; status: 'going' | 'interested' }[]>[] = [];
  for (let i = 0; i < eventIds.length; i += CHUNK) {
    const chunk = eventIds.slice(i, i + CHUNK);
    chunks.push(
      supabase
        .from('event_interests')
        .select('event_id, status')
        .eq('user_id', userId)
        .in('event_id', chunk)
        .then(({ data }) => (data ?? []) as { event_id: string; status: 'going' | 'interested' }[]),
    );
  }
  const results = await Promise.all(chunks);
  const map: Record<string, 'going' | 'interested'> = {};
  for (const rows of results) for (const row of rows) map[row.event_id] = row.status;
  return map;
}

// Recommended = combined personal + popularity ranking. Never returns
// empty (falls back to popularity signals for new users with no history).
// Returns the full sorted list so the caller can page through it
// client-side without another round-trip.
//
// Signals (each additive):
//   - categoryBonus (×3): event category is one the user's RSVP'd to before
//   - neighborhoodBonus (×2): event neighborhood matches a past neighborhood
//   - recencyBonus (×1): event starts within the next 7 days
//   - popularityBonus (×0.5): RSVP count from other users (capped at 6)
async function computeRecommended(
  events: ExploreEvent[],
  interestByEventId: Record<string, 'going' | 'interested'>,
  eventIds: string[],
  myCategories: Set<EventCategory> = new Set(),
  myNeighborhoods: Set<string> = new Set(),
  opts: { excludeRsvpd: boolean } = { excludeRsvpd: true },
): Promise<ExploreEvent[]> {
  if (events.length === 0) return [];

  const rsvpCounts = await loadRsvpCounts(eventIds);
  const now = Date.now();
  const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;

  return events
    .filter((e) => !opts.excludeRsvpd || !interestByEventId[e.id]) // browse: don't recommend what I've RSVP'd to
    .map((e) => {
      const cat = e.category ?? classifyEvent({ title: e.title, venueName: e.venue_name, source: e.source });
      const categoryBonus = myCategories.has(cat) ? 3 : 0;
      const neighborhoodBonus = e.neighborhood && myNeighborhoods.has(e.neighborhood) ? 2 : 0;
      const recencyBonus = new Date(e.date).getTime() - now < SEVEN_DAYS ? 1 : 0;
      const popularityBonus = Math.min(rsvpCounts.get(e.id) ?? 0, 6) * 0.5;
      const score = categoryBonus + neighborhoodBonus + recencyBonus + popularityBonus;
      return { event: e, score };
    })
    .sort((a, b) => b.score - a.score || a.event.date.localeCompare(b.event.date))
    .map((s) => s.event);
}

// Aggregate only: event_interests rows are readable for your network alone
// (RLS, 2026-09-11), so a client-side count would undercount. The RPC is
// SECURITY DEFINER and returns per-event totals, nothing about who.
//
// Counts are cached per event id for a few minutes: a category tap mostly
// re-asks about ids the last load already priced, so only new ids go to
// the RPC. loadFeedCache clears it (a refreshKey bump = something changed).
const rsvpCountCache = new Map<string, { count: number; at: number }>();
const RSVP_COUNT_TTL_MS = 5 * 60 * 1000;

async function loadRsvpCounts(eventIds: string[]): Promise<Map<string, number>> {
  const now = Date.now();
  const counts = new Map<string, number>();
  const missing: string[] = [];
  for (const id of eventIds) {
    const hit = rsvpCountCache.get(id);
    if (hit && now - hit.at < RSVP_COUNT_TTL_MS) counts.set(id, hit.count);
    else missing.push(id);
  }
  if (missing.length === 0) return counts;
  const chunks: PromiseLike<{ event_id: string; rsvp_count: number }[]>[] = [];
  for (let i = 0; i < missing.length; i += CHUNK) {
    const chunk = missing.slice(i, i + CHUNK);
    chunks.push(
      supabase
        .rpc('event_rsvp_counts', { event_ids: chunk })
        .then(({ data }) => (data ?? []) as { event_id: string; rsvp_count: number }[]),
    );
  }
  const results = await Promise.all(chunks);
  const fetched = new Set<string>();
  for (const rows of results) {
    for (const row of rows) {
      const n = Number(row.rsvp_count);
      counts.set(row.event_id, n);
      rsvpCountCache.set(row.event_id, { count: n, at: now });
      fetched.add(row.event_id);
    }
  }
  // The RPC omits zero-count ids; remember those as zero so they don't
  // get re-asked on the next tap.
  for (const id of missing) if (!fetched.has(id)) rsvpCountCache.set(id, { count: 0, at: now });
  return counts;
}
