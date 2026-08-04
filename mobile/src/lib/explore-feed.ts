// Explore feed loader. Mirrors the web page.tsx's query pattern but pulls
// everything client-side — RLS on event_interests + users allows authenticated
// reads, and get_friend_and_fof_user_ids() is the existing SECURITY DEFINER
// RPC used to traverse the friendship graph past friendship-RLS.

import { supabase } from './supabase';
import { classifyEvent, type EventCategory } from './event-categories';
import { getTimeRangeBounds, type TimeRangeKey } from './time-ranges';
import { FRIENDS_VALUE, MY_EVENTS_VALUE } from './sources';

const SECTION_LIMIT = 15;
const FOR_YOU_LIMIT = 5;

export type ExploreEvent = {
  id: string;
  title: string;
  date: string;
  venue_name: string | null;
  street_address: string | null;
  neighborhood: string | null;
  external_url: string | null;
  cover_image_url: string | null;
  source: string;
  created_by: string | null;
  creator: { id: string; name: string; profile_photo_url: string | null } | null;
  series: { id: string; name: string; cadence: string | null } | null;
};

export type FriendAttendee = {
  id: string;
  name: string;
  photoUrl: string | null;
  status: 'going' | 'interested';
};

export type ExploreFilters = {
  neighborhoods: string[];
  venues: string[];
  sources: string[];
  timeRange: TimeRangeKey | 'custom' | '';
  dateFrom?: string;
  dateTo?: string;
};

export type ExploreFeed = {
  events: ExploreEvent[];
  interestByEventId: Record<string, 'going' | 'interested'>;
  friendActivityByEventId: Record<string, FriendAttendee[]>;
  forYouEventIds: string[];
};

const SELECT = '*, creator:users!created_by(id,name,profile_photo_url), series(id,name,cadence)';

export async function loadExploreFeed(userId: string, filters: ExploreFilters): Promise<ExploreFeed> {
  const { neighborhoods, venues, sources, timeRange, dateFrom, dateTo } = filters;
  const isMyEvents = sources.includes(MY_EVENTS_VALUE);
  const isFriendsCreated = sources.includes(FRIENDS_VALUE);

  const dateBounds =
    timeRange === 'this_week' || timeRange === 'this_weekend' || timeRange === 'next_week'
      ? getTimeRangeBounds(timeRange)
      : timeRange === 'custom' && dateFrom && dateTo && dateFrom <= dateTo
        ? { start: new Date(dateFrom).toISOString(), end: new Date(dateTo + 'T23:59:59').toISOString() as string | null }
        : { start: new Date().toISOString(), end: null as string | null };

  let events: ExploreEvent[] = [];

  if (isMyEvents) {
    let query = supabase
      .from('events')
      .select(SELECT)
      .eq('created_by', userId)
      .gte('date', dateBounds.start)
      .order('date', { ascending: true })
      .limit(75);
    if (dateBounds.end) query = query.lte('date', dateBounds.end);
    if (neighborhoods.length > 0) query = query.in('neighborhood', neighborhoods);
    if (venues.length > 0) query = query.in('venue_name', venues);
    const { data } = await query;
    events = (data ?? []) as unknown as ExploreEvent[];
  } else if (isFriendsCreated) {
    const creatorIds = await getFriendAndFofIds();
    if (creatorIds.length > 0) {
      let query = supabase
        .from('events')
        .select(SELECT)
        .in('created_by', creatorIds)
        .gte('date', dateBounds.start)
        .order('date', { ascending: true })
        .limit(75);
      if (dateBounds.end) query = query.lte('date', dateBounds.end);
      if (neighborhoods.length > 0) query = query.in('neighborhood', neighborhoods);
      if (venues.length > 0) query = query.in('venue_name', venues);
      const { data } = await query;
      events = (data ?? []) as unknown as ExploreEvent[];
    }
  } else if (timeRange) {
    let query = supabase
      .from('events')
      .select(SELECT)
      .gte('date', dateBounds.start)
      .order('date', { ascending: true })
      .limit(75);
    if (dateBounds.end) query = query.lte('date', dateBounds.end);
    if (neighborhoods.length > 0) query = query.in('neighborhood', neighborhoods);
    if (venues.length > 0) query = query.in('venue_name', venues);
    if (sources.length > 0) query = query.in('source', sources);
    query = query.or('source.neq.nyc_gov,neighborhood.not.is.null');
    const { data } = await query;
    events = (data ?? []) as unknown as ExploreEvent[];
  } else {
    // No time filter: parallel queries per section so a busy section can't
    // exhaust the limit before the others are fetched.
    const now = new Date().toISOString();
    const thisWeek = getTimeRangeBounds('this_week');
    const thisWeekend = getTimeRangeBounds('this_weekend');
    const nextWeek = getTimeRangeBounds('next_week');
    const per = SECTION_LIMIT + 5;

    // Supabase's builder chain is a PITA to type; keep the query as `any` here.
    // The result cast at the end is what matters.
    const base = async (start: string, end: string | null): Promise<{ data: ExploreEvent[] | null }> => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let q: any = supabase.from('events').select(SELECT).gte('date', start).order('date', { ascending: true }).limit(per);
      if (end) q = q.lte('date', end);
      if (neighborhoods.length > 0) q = q.in('neighborhood', neighborhoods);
      if (venues.length > 0) q = q.in('venue_name', venues);
      if (sources.length > 0) q = q.in('source', sources);
      q = q.or('source.neq.nyc_gov,neighborhood.not.is.null');
      return q as Promise<{ data: ExploreEvent[] | null }>;
    };

    const [r1, r2, r3] = await Promise.all([
      base(now, thisWeek.end),
      base(thisWeekend.start, thisWeekend.end),
      base(nextWeek.start, nextWeek.end),
    ]);

    const seen = new Set<string>();
    events = [...(r1.data ?? []), ...(r2.data ?? []), ...(r3.data ?? [])].filter((e) => {
      if (seen.has(e.id)) return false;
      seen.add(e.id);
      return true;
    });
  }

  const eventIds = events.map((e) => e.id);
  if (eventIds.length === 0) {
    return { events, interestByEventId: {}, friendActivityByEventId: {}, forYouEventIds: [] };
  }

  // My interests + friend activity in parallel.
  const [myInterestsRes, friendActivityMap, friendIds] = await Promise.all([
    supabase
      .from('event_interests')
      .select('event_id, status')
      .eq('user_id', userId)
      .in('event_id', eventIds),
    loadFriendActivity(userId, eventIds),
    getDirectFriendIds(userId),
  ]);

  const interestByEventId: Record<string, 'going' | 'interested'> = {};
  for (const row of myInterestsRes.data ?? []) {
    interestByEventId[row.event_id] = row.status as 'going' | 'interested';
  }

  // For You ranking — only on the default view.
  const isDefaultView =
    !isMyEvents && !isFriendsCreated && !timeRange &&
    neighborhoods.length === 0 && venues.length === 0 && sources.length === 0;

  let forYouEventIds: string[] = [];
  if (isDefaultView) {
    forYouEventIds = await computeForYouRanking(userId, events, interestByEventId, friendIds);
  }

  return { events, interestByEventId, friendActivityByEventId: friendActivityMap, forYouEventIds };
}

async function getFriendAndFofIds(): Promise<string[]> {
  const { data } = await supabase.rpc('get_friend_and_fof_user_ids');
  return ((data as { user_id: string }[] | null) ?? []).map((r) => r.user_id);
}

async function getDirectFriendIds(userId: string): Promise<string[]> {
  const { data } = await supabase
    .from('friendships')
    .select('requester_id, addressee_id')
    .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
    .eq('status', 'accepted');
  return ((data as { requester_id: string; addressee_id: string }[] | null) ?? []).map((f) =>
    f.requester_id === userId ? f.addressee_id : f.requester_id
  );
}

async function loadFriendActivity(
  userId: string,
  eventIds: string[]
): Promise<Record<string, FriendAttendee[]>> {
  const friendIds = await getDirectFriendIds(userId);
  if (friendIds.length === 0) return {};

  const { data } = await supabase
    .from('event_interests')
    .select('event_id, status, user:users(id,name,profile_photo_url)')
    .in('user_id', friendIds)
    .in('event_id', eventIds);

  type Row = {
    event_id: string;
    status: 'going' | 'interested';
    user: { id: string; name: string; profile_photo_url: string | null } | null;
  };

  const map: Record<string, FriendAttendee[]> = {};
  for (const row of ((data ?? []) as unknown as Row[])) {
    if (!row.user) continue;
    if (!map[row.event_id]) map[row.event_id] = [];
    map[row.event_id].push({
      id: row.user.id,
      name: row.user.name,
      photoUrl: row.user.profile_photo_url,
      status: row.status,
    });
  }
  return map;
}

async function computeForYouRanking(
  userId: string,
  events: ExploreEvent[],
  interestByEventId: Record<string, 'going' | 'interested'>,
  directFriendIds: string[]
): Promise<string[]> {
  const eventIds = events.map((e) => e.id);
  if (eventIds.length === 0) return [];

  const { data: relations } = await supabase.rpc('get_friend_and_fof_user_ids');
  const rows = (relations as { user_id: string; relation: 'friend' | 'fof' }[] | null) ?? [];
  const directSet = new Set(directFriendIds);
  const fofSet = new Set(rows.filter((r) => r.relation === 'fof').map((r) => r.user_id));
  const allSocialIds = [...directFriendIds, ...fofSet];
  if (allSocialIds.length === 0) return [];

  const [socialRes, myAllInterestsRes] = await Promise.all([
    supabase
      .from('event_interests')
      .select('event_id, user_id, status')
      .in('user_id', allSocialIds)
      .in('event_id', eventIds),
    supabase
      .from('event_interests')
      .select('status, event:events(title, venue_name, source, neighborhood)')
      .eq('user_id', userId),
  ]);

  type PastRow = { status: string; event: { title: string; venue_name: string | null; source: string | null; neighborhood: string | null } | null };
  const myCategories = new Set<EventCategory>();
  const myNeighborhoods = new Set<string>();
  for (const r of ((myAllInterestsRes.data ?? []) as unknown as PastRow[])) {
    if (!r.event) continue;
    myCategories.add(classifyEvent({ title: r.event.title, venueName: r.event.venue_name, source: r.event.source }));
    if (r.event.neighborhood) myNeighborhoods.add(r.event.neighborhood);
  }

  type Tally = { directGoing: number; fofGoing: number; directInterested: number; fofInterested: number };
  const tallies: Record<string, Tally> = {};
  for (const r of ((socialRes.data ?? []) as { event_id: string; user_id: string; status: 'going' | 'interested' }[])) {
    if (!tallies[r.event_id]) tallies[r.event_id] = { directGoing: 0, fofGoing: 0, directInterested: 0, fofInterested: 0 };
    const t = tallies[r.event_id];
    const isDirect = directSet.has(r.user_id);
    const isFof = !isDirect && fofSet.has(r.user_id);
    if (r.status === 'going') { if (isDirect) t.directGoing++; else if (isFof) t.fofGoing++; }
    else if (r.status === 'interested') { if (isDirect) t.directInterested++; else if (isFof) t.fofInterested++; }
  }

  const now = Date.now();
  const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;

  return events
    .map((e) => {
      if (interestByEventId[e.id]) return { id: e.id, score: 0 };
      const t = tallies[e.id] ?? { directGoing: 0, fofGoing: 0, directInterested: 0, fofInterested: 0 };
      const social = t.directGoing * 8 + t.fofGoing * 3 + t.directInterested * 2 + t.fofInterested * 1;
      const cat = classifyEvent({ title: e.title, venueName: e.venue_name, source: e.source });
      const categoryBonus = myCategories.has(cat) ? 3 : 0;
      const neighborhoodBonus = e.neighborhood && myNeighborhoods.has(e.neighborhood) ? 2 : 0;
      const recencyBonus = new Date(e.date).getTime() - now < SEVEN_DAYS ? 1 : 0;
      return { id: e.id, score: social + categoryBonus + neighborhoodBonus + recencyBonus };
    })
    .filter((e) => e.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, FOR_YOU_LIMIT)
    .map((e) => e.id);
}
