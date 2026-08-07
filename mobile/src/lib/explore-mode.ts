// Explore-mode data loader for the Atlas map.
//
// Fetches upcoming events within the active week window, excludes any event
// already RSVP'd/interested by the viewer, direct friends, or friends-of-
// friends (those show up in Friends mode instead), and scores the remainder
// by category-affinity + neighborhood-affinity + recency. The viewport pass
// (in friends-activity-view.tsx) filters this ranked list to the current map
// bounding box and takes the top 30.

import { supabase } from './supabase';
import { classifyEvent, type EventCategory } from './event-categories';
import type { OwnEvent } from './friend-graph';

export type ExploreCandidate = OwnEvent & { score: number };

type EventRow = {
  id: string;
  title: string;
  date: string;
  venue_name: string | null;
  neighborhood: string | null;
  latitude: number | null;
  longitude: number | null;
  external_url: string | null;
  source: string;
};

type MyInterestRow = {
  event: {
    title: string;
    venue_name: string | null;
    neighborhood: string | null;
    source: string | null;
  } | null;
};

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
// Search overrides the week slider and scans forward from today. Six months
// covers realistic planning windows (festivals, weddings) without dragging in
// stale far-future entries. Combined with date-asc sort + the top-N cap, users
// almost always see near-term matches first anyway.
const SEARCH_HORIZON_MS = 180 * 24 * 60 * 60 * 1000;

export async function loadExploreCandidates(
  viewerId: string,
  weekStart: Date,
  weekEnd: Date,
  categoryFilter: Set<EventCategory>,
  searchQuery: string = '',
): Promise<ExploreCandidate[]> {
  const isSearching = searchQuery.length > 0;
  // Search ignores the week slider — user has explicit intent, so scan
  // forward from today across the search horizon. Non-search paths respect
  // the slider bounds.
  const effectiveStart = isSearching ? new Date() : weekStart;
  const effectiveEnd = isSearching
    ? new Date(Date.now() + SEARCH_HORIZON_MS)
    : weekEnd;
  const [eventsRes, networkIds, myInterestsRes] = await Promise.all([
    fetchWindowEvents(effectiveStart, effectiveEnd, searchQuery),
    // Search overrides the network-exclusion, so skip fetching network ids
    // in that path. Saves an RPC when the user is being explicit.
    isSearching ? Promise.resolve([]) : fetchNetworkUserIds(viewerId),
    fetchMyAffinity(viewerId),
  ]);

  if (eventsRes.length === 0) return [];

  // Exclude events any network user has RSVP'd to. Skipped when searching —
  // if the user types "yoga" and a friend is going to Bikram, they still
  // want to see it.
  const excluded = isSearching
    ? new Set<string>()
    : await fetchExcludedEventIds(networkIds, eventsRes.map((e) => e.id));

  const { categories: myCategories, neighborhoods: myNeighborhoods } = myInterestsRes;
  const isColdStart = myCategories.size === 0 && myNeighborhoods.size === 0;
  const now = Date.now();

  const candidates: ExploreCandidate[] = [];
  for (const e of eventsRes) {
    if (excluded.has(e.id)) continue;
    if (e.latitude == null || e.longitude == null) continue;
    const category = classifyEvent({ title: e.title, venueName: e.venue_name, source: e.source });
    if (categoryFilter.size > 0 && !categoryFilter.has(category)) continue;

    const score = isColdStart
      ? 0
      : (myCategories.has(category) ? 3 : 0) +
        (e.neighborhood && myNeighborhoods.has(e.neighborhood) ? 2 : 0) +
        (new Date(e.date).getTime() - now < SEVEN_DAYS_MS ? 1 : 0);

    candidates.push({
      eventId: e.id,
      title: e.title,
      date: e.date,
      venueName: e.venue_name,
      neighborhood: e.neighborhood,
      latitude: e.latitude,
      longitude: e.longitude,
      externalUrl: e.external_url,
      source: e.source,
      score,
    });
  }

  // Search: user has explicit intent, chronological is more useful than
  // score ("when's the next soccer" > "which soccer best matches my past").
  // Cold: no meaningful score → chronological.
  // Warm non-search: rank by score first, chronological tiebreak.
  if (isSearching || isColdStart) {
    candidates.sort((a, b) => a.date.localeCompare(b.date) || (b.score - a.score));
  } else {
    candidates.sort((a, b) => (b.score - a.score) || a.date.localeCompare(b.date));
  }
  return candidates;
}

async function fetchWindowEvents(weekStart: Date, weekEnd: Date, searchQuery: string): Promise<EventRow[]> {
  let q = supabase
    .from('events')
    .select('id,title,date,venue_name,neighborhood,latitude,longitude,external_url,source')
    .gte('date', weekStart.toISOString())
    .lt('date', weekEnd.toISOString())
    .order('date', { ascending: true })
    // Skip raw nyc_gov entries without a neighborhood — those are typically
    // uncategorizable and would leak in as bare category pins.
    .or('source.neq.nyc_gov,neighborhood.not.is.null');
  if (searchQuery.length > 0) {
    // Postgres LIKE special chars have no meaning in an event title so we
    // don't bother escaping them; substring match on title is enough for v1.
    q = q.ilike('title', `%${searchQuery}%`);
  }
  const { data } = await q;
  return (data as EventRow[] | null) ?? [];
}

async function fetchNetworkUserIds(viewerId: string): Promise<string[]> {
  const { data } = await supabase.rpc('get_friend_and_fof_user_ids');
  const rows = (data as { user_id: string }[] | null) ?? [];
  return [viewerId, ...rows.map((r) => r.user_id)];
}

async function fetchExcludedEventIds(userIds: string[], eventIds: string[]): Promise<Set<string>> {
  if (userIds.length === 0 || eventIds.length === 0) return new Set();
  const set = new Set<string>();
  // Chunk by 100 event_ids so the .in()-generated URL stays well under the
  // PostgREST URL length limit (~8KB). Sending a week's worth in one shot
  // (often 500+ ids) silently truncated / errored → exclusion Set came back
  // partial → network-RSVP'd events leaked into Explore.
  const CHUNK = 100;
  for (let i = 0; i < eventIds.length; i += CHUNK) {
    const chunk = eventIds.slice(i, i + CHUNK);
    const { data, error } = await supabase
      .from('event_interests')
      .select('event_id')
      .in('user_id', userIds)
      .in('event_id', chunk);
    if (error) {
      // eslint-disable-next-line no-console
      console.error('[explore-mode] exclusion query failed', error);
      continue;
    }
    for (const r of (data as { event_id: string }[] | null) ?? []) set.add(r.event_id);
  }
  return set;
}

async function fetchMyAffinity(viewerId: string): Promise<{
  categories: Set<EventCategory>;
  neighborhoods: Set<string>;
}> {
  const { data } = await supabase
    .from('event_interests')
    .select('event:events(title, venue_name, neighborhood, source)')
    .eq('user_id', viewerId);
  const categories = new Set<EventCategory>();
  const neighborhoods = new Set<string>();
  for (const r of ((data ?? []) as unknown as MyInterestRow[])) {
    if (!r.event) continue;
    categories.add(classifyEvent({ title: r.event.title, venueName: r.event.venue_name, source: r.event.source }));
    if (r.event.neighborhood) neighborhoods.add(r.event.neighborhood);
  }
  return { categories, neighborhoods };
}
