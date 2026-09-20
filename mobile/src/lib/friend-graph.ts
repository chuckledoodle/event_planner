// Friend graph + activity feed for the mobile client.
//
// Backend note: RLS on event_interests and users both allow reads by any
// authenticated user, so mobile can query them directly. get_friend_and_fof_user_ids
// is the SECURITY DEFINER RPC that traverses the friendship graph past RLS.

import { supabase } from './supabase';
import type { EventCategory } from './event-categories';

export type FriendActivityEvent = {
  eventId: string;
  title: string;
  date: string;
  venueName: string | null;
  borough: string | null;
  neighborhood: string | null;
  latitude: number | null;
  longitude: number | null;
  externalUrl: string | null;
  source: string;
  category: EventCategory | null;
  status: 'going' | 'interested';
  friend: {
    id: string;
    name: string;
    profilePhotoUrl: string | null;
    closeness: number;
  };
  isFriend: boolean;
};

export type OwnEvent = {
  eventId: string;
  title: string;
  date: string;
  venueName: string | null;
  neighborhood: string | null;
  latitude: number;
  longitude: number;
  externalUrl: string | null;
  source: string;
  category: EventCategory | null;
};

type Relation = 'friend' | 'fof';

type ActivityRow = {
  status: string;
  user_id: string;
  user: { id: string; name: string; profile_photo_url: string | null } | null;
  event: {
    id: string;
    title: string;
    date: string;
    venue_name: string | null;
    borough: string | null;
    neighborhood: string | null;
    latitude: number | null;
    longitude: number | null;
    external_url: string | null;
    source: string;
    category: EventCategory | null;
  } | null;
};

type MyInterestRow = {
  status: string;
  event: {
    id: string;
    title: string;
    date: string;
    venue_name: string | null;
    neighborhood: string | null;
    latitude: number | null;
    longitude: number | null;
    external_url: string | null;
    source: string;
    category: EventCategory | null;
  } | null;
};

export type FeedResult = {
  activityEvents: FriendActivityEvent[];
  myOwnEvents: OwnEvent[];
  userInterestsByEventId: Record<string, 'going' | 'interested'>;
  friendCount: number;
};

export async function loadFriendActivityFeed(viewerId: string): Promise<FeedResult> {
  // 1) All user IDs I can see activity from (direct friends + FOF through bridges).
  const { data: relations } = await supabase.rpc('get_friend_and_fof_user_ids');
  const rows = (relations as { user_id: string; relation: Relation }[] | null) ?? [];
  const friendIds = rows.filter((r) => r.relation === 'friend').map((r) => r.user_id);
  const friendIdSet = new Set(friendIds);
  const allUserIds = rows.map((r) => r.user_id);

  // 2) My own RSVPs — surfaces events no friend attends AND badges friend-attended events.
  const { data: myInterestData } = await supabase
    .from('event_interests')
    // upcoming_events: the map only ever shows weeks from now, so past
    // RSVPs stay on the server. Hidden (swept) events drop off the map;
    // cancelled ones stay so the pin can carry the badge from My Plans.
    .select('status, event:upcoming_events(id,title,date,venue_name,neighborhood,latitude,longitude,external_url,source,category)')
    .eq('user_id', viewerId)
    .is('event.hidden_at', null);

  const myInterests = ((myInterestData ?? []) as unknown as MyInterestRow[]).filter((r) => r.event !== null);
  const userInterestsByEventId: Record<string, 'going' | 'interested'> = Object.fromEntries(
    myInterests.map((r) => [r.event!.id, r.status as 'going' | 'interested'])
  );

  // 3) Closeness scoring: for each direct friend, count past-going events we shared.
  //    Ranks whose face becomes the primary avatar in a cluster.
  const closenessByUserId = await computeClosenessMap(viewerId, friendIds);

  // 4) Activity rows for friends + FOF.
  let activityEvents: FriendActivityEvent[] = [];
  if (allUserIds.length > 0) {
    const { data: activityData } = await supabase
      .from('event_interests')
      .select('status, user_id, user:users(id,name,profile_photo_url), event:upcoming_events(id,title,date,venue_name,borough,neighborhood,latitude,longitude,external_url,source,category)')
      .in('user_id', allUserIds)
      .is('event.hidden_at', null);

    activityEvents = ((activityData ?? []) as unknown as ActivityRow[])
      .filter((r) => r.event !== null && r.user !== null)
      .map((r) => ({
        eventId: r.event!.id,
        title: r.event!.title,
        date: r.event!.date,
        venueName: r.event!.venue_name,
        borough: r.event!.borough,
        neighborhood: r.event!.neighborhood,
        latitude: r.event!.latitude,
        longitude: r.event!.longitude,
        externalUrl: r.event!.external_url,
        source: r.event!.source,
        category: r.event!.category,
        status: r.status as 'going' | 'interested',
        friend: {
          id: r.user!.id,
          name: r.user!.name,
          profilePhotoUrl: r.user!.profile_photo_url,
          closeness: closenessByUserId.get(r.user_id) ?? 0,
        },
        isFriend: friendIdSet.has(r.user_id),
      }));
  }

  // 5) My events with coords that no friend is attending — otherwise they'd never appear.
  const activityIds = new Set(activityEvents.map((e) => e.eventId));
  const myOwnEvents: OwnEvent[] = myInterests
    .filter((r) => r.event!.latitude != null && r.event!.longitude != null && !activityIds.has(r.event!.id))
    .map((r) => ({
      eventId: r.event!.id,
      title: r.event!.title,
      date: r.event!.date,
      venueName: r.event!.venue_name,
      neighborhood: r.event!.neighborhood,
      latitude: r.event!.latitude!,
      longitude: r.event!.longitude!,
      externalUrl: r.event!.external_url,
      source: r.event!.source,
      category: r.event!.category,
    }));

  return { activityEvents, myOwnEvents, userInterestsByEventId, friendCount: friendIds.length };
}

async function computeClosenessMap(viewerId: string, userIds: string[]): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (userIds.length === 0) return map;

  const nowIso = new Date().toISOString();
  const { data: mineGoing } = await supabase
    .from('event_interests')
    .select('event_id, event:events(date)')
    .eq('user_id', viewerId)
    .eq('status', 'going');

  type Row = { event_id: string; event: { date: string } | null };
  const myPastGoingIds = ((mineGoing ?? []) as unknown as Row[])
    .filter((r) => r.event && r.event.date < nowIso)
    .map((r) => r.event_id);

  if (myPastGoingIds.length === 0) return map;

  const { data: overlap } = await supabase
    .from('event_interests')
    .select('user_id')
    .in('user_id', userIds)
    .in('event_id', myPastGoingIds)
    .eq('status', 'going');

  for (const row of (overlap ?? []) as { user_id: string }[]) {
    map.set(row.user_id, (map.get(row.user_id) ?? 0) + 1);
  }
  return map;
}
