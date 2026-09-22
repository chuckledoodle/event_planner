// Sheet body. If a hint was passed via openEvent(), we seed state from it and
// render the header + RSVP + friends immediately — no full-page spinner. The
// full event row + attendees + my interest fetch in the background and merge
// in as they arrive (Google Maps pattern). Fields not in the hint (description,
// host, cover, full attendee lists) only appear once the fetch resolves.
//
// Interactive elements are plain RN Pressable (matches EventInterestButton
// in the same sheet, which works). Do NOT use gorhom's TouchableOpacity —
// it silently swallowed taps in testing.

import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { Image } from 'expo-image';
import { Check, Flag, Share2, X } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';

import AsyncStorage from '@react-native-async-storage/async-storage';

import EventInterestButton from './event-interest-button';
import { useEventSheet, type EventSheetHint } from './event-sheet-context';
import { useShareSheet } from './share-sheet-context';
import FriendRow from '@/components/friends/friend-row';
import { useFriendSheet, type FriendSheetHint } from '@/components/friends/friend-sheet-context';
import type { PinFriend } from '@/components/friends/event-pin';
import { useSession } from '@/lib/auth';
import { eventVenueLabel } from '@/lib/event-location';
import { isSignupSource, isTicketed } from '@/lib/sources';
import { STATUS_COLORS } from '@/lib/status-colors';
import { supabase } from '@/lib/supabase';

type EventCore = {
  id: string;
  title: string;
  description: string | null;
  date: string;
  venue_name: string | null;
  borough: string | null;
  neighborhood: string | null;
  street_address: string | null;
  cover_image_url: string | null;
  external_url: string | null;
  source: string;
  admission_type: 'walk_in' | 'reserve' | 'ticket_paid' | 'pwyw' | 'door' | null;
  creator: { id: string; name: string; profile_photo_url: string | null } | null;
  series: { id: string; name: string; cadence: string | null } | null;
  // Lifecycle flags (optional: hint-built cores don't carry them).
  cancelled_at?: string | null;
  hidden_at?: string | null;
};

type AttendeeRow = {
  status: string;
  user_id: string;
  user: { id: string; name: string; profile_photo_url: string | null } | null;
};

// event_interests row with its event id: the batched series fetch pulls every
// date's attendees in one query and splits them by event afterwards.
type SeriesAttendeeRow = AttendeeRow & { event_id: string };

type Attendee = {
  id: string;
  name: string;
  photoUrl: string | null;
  status: 'going' | 'interested';
  closeness: number;
  isMe: boolean;
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/New_York',
  });
}

async function getClosenessMap(viewerId: string, userIds: string[]): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (userIds.length === 0) return map;
  const nowIso = new Date().toISOString();
  const { data: mineGoing } = await supabase
    .from('event_interests')
    .select('event_id, event:events(date)')
    .eq('user_id', viewerId)
    .eq('status', 'going');
  type Row = { event_id: string; event: { date: string } | null };
  const pastIds = ((mineGoing ?? []) as unknown as Row[])
    .filter((r) => r.event && r.event.date < nowIso)
    .map((r) => r.event_id);
  if (pastIds.length === 0) return map;
  const { data: overlap } = await supabase
    .from('event_interests')
    .select('user_id')
    .in('user_id', userIds)
    .in('event_id', pastIds)
    .eq('status', 'going');
  for (const row of (overlap ?? []) as { user_id: string }[]) {
    map.set(row.user_id, (map.get(row.user_id) ?? 0) + 1);
  }
  return map;
}

// Rows → Going / Interested lists. "Me" first in its section, then closeness
// desc, then name asc. Closeness is optional: callers that only have the rows
// pass an empty map and re-sort once closeness lands.
function rowsToAttendees(
  rows: AttendeeRow[],
  myId: string,
  closenessMap: Map<string, number>
): { going: Attendee[]; interested: Attendee[] } {
  const sortByCloseness = (a: Attendee, b: Attendee) => {
    if (a.isMe !== b.isMe) return a.isMe ? -1 : 1;
    return b.closeness - a.closeness || a.name.localeCompare(b.name);
  };
  const attendees: Attendee[] = rows
    .filter((r) => r.user !== null)
    .map((r) => ({
      id: r.user!.id,
      name: r.user!.name,
      photoUrl: r.user!.profile_photo_url,
      status: r.status as 'going' | 'interested',
      closeness: closenessMap.get(r.user_id) ?? 0,
      isMe: r.user_id === myId,
    }));
  return {
    going: attendees.filter((a) => a.status === 'going').sort(sortByCloseness),
    interested: attendees.filter((a) => a.status === 'interested').sort(sortByCloseness),
  };
}

// Hint's `friends` are a subset of eventual attendees (only ones the map's
// grouping already had); render them as a stopgap section until the full
// attendee fetch lands, then swap to the real ones.
function friendsToAttendees(friends: PinFriend[], myId: string): Attendee[] {
  return friends.map((f) => ({
    id: f.id,
    name: f.name,
    photoUrl: f.photoUrl,
    status: f.status,
    closeness: f.closeness,
    isMe: f.id === myId,
  }));
}

function DateChip({
  dateIso,
  selected,
  myStatus,
  onPress,
}: {
  dateIso: string;
  selected: boolean;
  /** My RSVP on this date, if any: outlines the chip in the status colour. */
  myStatus?: 'going' | 'interested' | null;
  onPress: () => void;
}) {
  const d = new Date(dateIso);
  const label = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  return (
    <Pressable
      onPress={onPress}
      disabled={selected}
      style={myStatus ? { borderColor: STATUS_COLORS[myStatus], borderWidth: 2 } : undefined}
      className={`rounded-full border px-3 py-1.5 ${
        selected ? 'border-[#3B7DD8] bg-[#3B7DD8]' : 'border-white/15 bg-white/5 active:bg-white/10'
      }`}>
      <Text className={`text-[11px] font-semibold ${selected ? 'text-white' : 'text-[#F2F2F5]'}`}>
        {label}
      </Text>
    </Pressable>
  );
}

function AttendeeSection({
  label,
  color,
  attendees,
  onOpenFriend,
}: {
  label: string;
  color: string;
  attendees: Attendee[];
  onOpenFriend: (id: string, hint?: FriendSheetHint) => void;
}) {
  if (attendees.length === 0) return null;
  return (
    <View className="gap-2">
      <View className="flex-row items-center gap-2">
        <View style={{ backgroundColor: color, width: 8, height: 8, borderRadius: 4 }} />
        <Text className="text-xs font-semibold uppercase tracking-wider text-[#52525C]">
          {label} ({attendees.length})
        </Text>
      </View>
      <View className="gap-2">
        {attendees.map((a) => (
          <Pressable
            key={a.id}
            onPress={() => onOpenFriend(a.id, { name: a.name, profilePhotoUrl: a.photoUrl })}
            // "You" row takes the status colour: green when Going, blue when
            // Interested, matching the buttons and the calendar chips.
            className={`flex-row items-center rounded-xl border px-3 py-2.5 ${
              a.isMe
                ? a.status === 'going'
                  ? 'border-emerald-500/40 bg-emerald-600/15'
                  : 'border-[#3B7DD8]/30 bg-[#3B7DD8]/10'
                : 'border-white/8 bg-[#080D16] active:bg-white/5'
            }`}>
            <View className="flex-1">
              <FriendRow name={a.isMe ? 'You' : a.name} profilePhotoUrl={a.photoUrl} />
            </View>
            {a.isMe ? (
              <Text
                className={`text-[10px] font-semibold uppercase tracking-wider ${
                  a.status === 'going' ? 'text-emerald-400' : 'text-[#3B7DD8]'
                }`}>
                Me
              </Text>
            ) : null}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

type Props = {
  eventId: string;
  hint?: EventSheetHint;
  onClose: () => void;
};

export default function EventDetailContent({ eventId, hint, onClose }: Props) {
  const { session, profile } = useSession();
  const { bumpRefresh, openEvent } = useEventSheet();
  const { openFriend } = useFriendSheet();
  const { openShare } = useShareSheet();
  const userId = session?.user.id;

  // Seed everything the hint gave us so the sheet paints immediately.
  const [core, setCore] = useState<EventCore | null>(() =>
    hint
      ? {
          id: eventId,
          title: hint.title,
          date: hint.date,
          venue_name: hint.venueName ?? null,
          external_url: hint.externalUrl ?? null,
          description: null,
          borough: null,
          neighborhood: null,
          street_address: null,
          cover_image_url: null,
          source: hint.source ?? '',
          admission_type: hint.admissionType ?? null,
          creator: null,
          series: null,
        }
      : null
  );
  const [going, setGoing] = useState<Attendee[]>(() =>
    userId && hint?.friends ? friendsToAttendees(hint.friends.filter((f) => f.status === 'going'), userId) : []
  );
  const [interested, setInterested] = useState<Attendee[]>(() =>
    userId && hint?.friends
      ? friendsToAttendees(hint.friends.filter((f) => f.status === 'interested'), userId)
      : []
  );
  const [myInterest, setMyInterest] = useState<'going' | 'interested' | null>(hint?.myInterest ?? null);
  const [attendeesLoaded, setAttendeesLoaded] = useState(false);
  // Nudge state — true when the user tapped "Get tickets" for this event and
  // hasn't yet returned. Set from AsyncStorage on mount; cleared on unmount so
  // the elevated nudge only shows on the first return visit.
  const [nudgeElevated, setNudgeElevated] = useState(false);
  // RSVPs are for upcoming events only (the DB refuses them past the start
  // time, 2026-09-19). Read the clock once per sheet open, not per render.
  const [openedAt] = useState(() => Date.now());
  // Other instances of this same recurring event (same title + venue),
  // fetched after the primary loads so the user can hop to a different date.
  const [siblings, setSiblings] = useState<{ id: string; date: string }[]>(() => hint?.siblings ?? []);
  // My RSVP per date in the strip (series only): outlines the chips I've
  // acted on in the status colour. Loaded whenever the strip changes.
  const [myStatusByDate, setMyStatusByDate] = useState<Record<string, 'going' | 'interested'>>({});
  // Attendee rows per date in the strip, fetched in the same query. A
  // date-chip hop seeds the Going / Interested lists from here so the
  // switch paints at once instead of pausing on a round trip (TestFlight,
  // 2026-09-16). load() refreshes the current date's entry after every
  // RSVP write, so a hop back never shows a pre-RSVP list. State, not a
  // ref: the hop block below reads it during render.
  const [attendeesByEvent, setAttendeesByEvent] = useState(() => new Map<string, AttendeeRow[]>());
  useEffect(() => {
    if (!userId) return;
    const ids = [eventId, ...siblings.map((s) => s.id)];
    if (ids.length < 2) return;
    let cancelled = false;
    supabase
      .from('event_interests')
      .select('event_id, status, user_id, user:users(id,name,profile_photo_url)')
      .in('event_id', ids)
      .then(({ data }) => {
        if (cancelled) return;
        const rows = (data ?? []) as unknown as SeriesAttendeeRow[];
        const mine: Record<string, 'going' | 'interested'> = {};
        const byEvent = new Map<string, AttendeeRow[]>(ids.map((id) => [id, []]));
        for (const r of rows) {
          byEvent.get(r.event_id)?.push(r);
          if (r.user_id === userId) mine[r.event_id] = r.status as 'going' | 'interested';
        }
        setAttendeesByEvent((prev) => new Map([...prev, ...byEvent]));
        setMyStatusByDate(mine);
      });
    return () => { cancelled = true; };
  }, [userId, eventId, siblings]);

  // Same sheet instance across a date-chip hop (no remount: that re-laid out
  // the card and reset its scroll). When the event prop changes, patch the
  // few things that differ during this render: id + date on the header,
  // the highlighted chip, and the RSVP state. Description, cover, venue and
  // the chip strip stay as they are; load() reconciles the rest quietly.
  const [renderedEventId, setRenderedEventId] = useState(eventId);
  if (renderedEventId !== eventId) {
    setRenderedEventId(eventId);
    setCore((prev) =>
      prev && hint
        ? { ...prev, id: eventId, date: hint.date, title: hint.title, venue_name: hint.venueName ?? prev.venue_name }
        : prev
          ? { ...prev, id: eventId }
          : null
    );
    setMyInterest(hint?.myInterest ?? null);
    setNudgeElevated(false);
    if (hint?.siblings) setSiblings(hint.siblings);
    // Attendees belong to a date: never show the previous date's list under
    // the new header (a screenshot caught "You, Interested" under Sunday
    // after hopping from Saturday). The series prefetch usually has the new
    // date's rows already, so seed from it; otherwise a brief blank beats wrong.
    const prefetched = attendeesByEvent.get(eventId);
    if (prefetched && userId) {
      const seeded = rowsToAttendees(prefetched, userId, new Map());
      setGoing(seeded.going);
      setInterested(seeded.interested);
      setAttendeesLoaded(true);
    } else {
      setGoing([]);
      setInterested([]);
      setAttendeesLoaded(false);
    }
  }

  const load = useCallback(async () => {
    if (!userId) return;
    const [{ data: eventRaw }, { data: attendeesRaw }, { data: myInterestRaw }] = await Promise.all([
      supabase
        .from('events')
        .select('id,title,description,date,venue_name,borough,neighborhood,street_address,cover_image_url,external_url,source,admission_type,cancelled_at,hidden_at,creator:users!created_by(id,name,profile_photo_url),series(id,name,cadence)')
        .eq('id', eventId)
        .maybeSingle(),
      supabase
        .from('event_interests')
        .select('status, user_id, user:users(id,name,profile_photo_url)')
        .eq('event_id', eventId),
      supabase
        .from('event_interests')
        .select('status')
        .eq('event_id', eventId)
        .eq('user_id', userId)
        .maybeSingle(),
    ]);

    if (eventRaw) setCore(eventRaw as unknown as EventCore);

    // Fetch other instances of this same recurring event (same title + venue).
    // Runs in the background so the primary shows fast; siblings just make the
    // 'Also on' chip strip appear when they land. Upcoming only (the view):
    // past instances shouldn't leak into the chip strip.
    if (eventRaw) {
      const evt = eventRaw as unknown as EventCore;
      let q = supabase
        .from('upcoming_events')
        .select('id, date')
        .eq('title', evt.title)
        .neq('id', evt.id)
        .order('date', { ascending: true });
      q = evt.venue_name ? q.eq('venue_name', evt.venue_name) : q.is('venue_name', null);
      void q.then(({ data }) => {
        // Merge, don't replace: dates the strip already shows (from the hint)
        // stay put even if the fetch window (future only) wouldn't include them.
        const fetched = (data ?? []) as { id: string; date: string }[];
        setSiblings((prev) => {
          const byId = new Map(prev.map((p) => [p.id, p]));
          for (const f of fetched) byId.set(f.id, f);
          byId.delete(eventId);
          return [...byId.values()];
        });
      });
    }

    const rows = ((attendeesRaw ?? []) as unknown as AttendeeRow[]).filter((r) => r.user !== null);
    setAttendeesByEvent((prev) => new Map(prev).set(eventId, rows));

    const publish = (closenessMap: Map<string, number>) => {
      const lists = rowsToAttendees(rows, userId, closenessMap);
      setGoing(lists.going);
      setInterested(lists.interested);
    };

    // Attendees paint now (name order); closeness is two more round trips,
    // so it re-sorts in the background rather than gating the list.
    publish(new Map());
    setMyInterest((myInterestRaw?.status ?? null) as 'going' | 'interested' | null);
    setAttendeesLoaded(true);
    void getClosenessMap(userId, rows.map((r) => r.user_id)).then((closenessMap) => {
      if (closenessMap.size > 0) publish(closenessMap);
    });
  }, [eventId, userId]);

  useEffect(() => {
    load();
  }, [load]);

  // Get-tickets tap tracker: if the user tapped "Get tickets" on this event
  // previously, elevate the "I'm going" chip on this mount. Cleared on unmount
  // so returning later shows the plain (non-elevated) chip.
  useEffect(() => {
    if (!eventId) return;
    const key = `get_tickets_tapped:${eventId}`;
    let cancelled = false;
    AsyncStorage.getItem(key).then((v) => {
      if (!cancelled && v) setNudgeElevated(true);
    });
    return () => {
      cancelled = true;
      AsyncStorage.removeItem(key).catch(() => {});
    };
  }, [eventId]);

  async function handleGetTicketsPress(url: string) {
    await AsyncStorage.setItem(`get_tickets_tapped:${eventId}`, new Date().toISOString()).catch(() => {});
    Linking.openURL(url);
  }

  // Optimistic RSVP: the button, the Going/Interested lists and "You" row
  // all update from local state the instant the user taps. The full reload
  // and the global refresh run behind it instead of gating the UI.
  function applyMyInterest(status: 'going' | 'interested' | null) {
    if (!userId) return;
    setMyInterest(status);
    setMyStatusByDate((prev) => {
      const next = { ...prev };
      if (status) next[eventId] = status;
      else delete next[eventId];
      return next;
    });
    const strip = (list: Attendee[]) => list.filter((a) => !a.isMe);
    const me: Attendee = {
      id: userId,
      name: profile?.name ?? 'You',
      photoUrl: profile?.profile_photo_url ?? null,
      status: status ?? 'interested',
      closeness: 0,
      isMe: true,
    };
    setGoing((prev) => (status === 'going' ? [me, ...strip(prev)] : strip(prev)));
    setInterested((prev) => (status === 'interested' ? [me, ...strip(prev)] : strip(prev)));
    setAttendeesLoaded(true);
  }

  function reconcileAfterWrite() {
    void load();
    bumpRefresh();
  }

  async function handleMarkGoing() {
    if (!userId) return;
    applyMyInterest('going');
    setNudgeElevated(false);
    const { error } = await supabase
      .from('event_interests')
      .upsert({ user_id: userId, event_id: eventId, status: 'going' }, { onConflict: 'user_id,event_id' });
    if (error) {
      // Roll back on failure — reload restores true state.
      await load();
      return;
    }
    reconcileAfterWrite();
  }

  if (!userId) return null;

  const isPast = core ? new Date(core.date).getTime() < openedAt : false;

  const location = core?.neighborhood
    ? `${core.neighborhood}${core.borough ? ` · ${core.borough}` : ''}`
    : core?.borough;

  return (
    <>
      <Pressable
        onPress={onClose}
        hitSlop={12}
        style={{ position: 'absolute', top: 8, right: 12, zIndex: 10 }}
        className="h-8 w-8 items-center justify-center rounded-full bg-white/10">
        <X size={16} color="#F2F2F5" />
      </Pressable>

      <BottomSheetScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}>
        {core ? (
          <View className="gap-5">
            {core.cancelled_at ? (
              <View className="rounded-xl border border-red-400/40 bg-red-400/10 px-4 py-2.5">
                <Text className="text-sm font-semibold text-red-300">Cancelled</Text>
                <Text className="mt-0.5 text-xs text-[#8E8E98]">The organizer cancelled this event.</Text>
              </View>
            ) : core.hidden_at ? (
              <View className="rounded-xl border border-white/10 bg-white/5 px-4 py-2.5">
                <Text className="text-sm font-semibold text-[#F2F2F5]">No longer listed</Text>
                <Text className="mt-0.5 text-xs text-[#8E8E98]">This event dropped off its source listing. Check the link before going.</Text>
              </View>
            ) : null}
            <View className="gap-1.5">
              <Text className="text-[11px] font-semibold uppercase tracking-wider text-[#52525C]">
                {formatDate(core.date)}
              </Text>
              <Text className="pr-10 text-xl font-bold leading-tight text-[#F2F2F5]">
                {core.title}
              </Text>
              <Text className="text-sm text-[#8E8E98]">
                {eventVenueLabel(core)}
                {location ? ` · ${location}` : ''}
              </Text>
              {core.series ? (
                <View className="mt-1 self-start rounded-full bg-white/6 px-3 py-1">
                  <Text className="text-xs font-medium text-[#8E8E98]">
                    {core.series.name}
                    {core.series.cadence ? ` · ${core.series.cadence}` : ''}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* Recurring event date chips. Only appears when other instances
                of this (title + venue) exist. Tapping a chip swaps the sheet
                to that specific date. Current date's chip is highlighted. */}
            {siblings.length > 0 ? (
              <View className="gap-2">
                <Text className="text-[11px] font-semibold uppercase tracking-wider text-[#52525C]">
                  Also on
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 6, paddingVertical: 2 }}>
                  {/* Current + siblings in date order, selected by id: the strip
                      keeps its shape when the user hops between dates. */}
                  {[{ id: core.id, date: core.date }, ...siblings.filter((s) => s.id !== core.id)]
                    .sort((a, b) => a.date.localeCompare(b.date))
                    .map((s) => (
                      <View key={s.id}>
                      <DateChip
                        dateIso={s.date}
                        selected={s.id === core.id}
                        myStatus={myStatusByDate[s.id] ?? null}
                        onPress={() =>
                          s.id === core.id
                            ? undefined
                            : openEvent(s.id, {
                                title: core.title,
                                date: s.date,
                                venueName: core.venue_name,
                                externalUrl: core.external_url,
                                source: core.source,
                                admissionType: core.admission_type,
                                // Already known from the strip query: the RSVP
                                // button lands in the right state at once.
                                myInterest: myStatusByDate[s.id] ?? null,
                                siblings: [{ id: core.id, date: core.date }, ...siblings.filter((x) => x.id !== s.id)],
                              })
                        }
                      />
                      </View>
                    ))}
                </ScrollView>
              </View>
            ) : null}

            {/* Social first: WHO is going / interested. Above the fold at the
                45% snap so the primary answer is always "who's here?". */}
            {going.length === 0 && interested.length === 0 ? (
              attendeesLoaded ? (
                <Text className="py-2 text-center text-sm text-[#52525C]">No RSVPs yet.</Text>
              ) : null
            ) : (
              <View className="gap-5">
                <AttendeeSection label="Going" color={STATUS_COLORS.going} attendees={going} onOpenFriend={openFriend} />
                <AttendeeSection label="Interested" color={STATUS_COLORS.interested} attendees={interested} onOpenFriend={openFriend} />
              </View>
            )}

            {/* Past event: no RSVP, no Share (the recipient's Shared with me
                only lists upcoming events, so it would land nowhere), no
                ticket / source links (2026-09-22). Attendees, host and
                Report stay: they're the record, not a call to action. */}
            {isPast ? (
              <View className="justify-center rounded-xl border border-white/10 bg-white/5 px-4 py-2.5">
                <Text className="text-center text-sm text-[#8E8E98]">This event has passed</Text>
              </View>
            ) : (
              <View className="flex-row items-stretch gap-2">
                <View className="flex-1">
                  <EventInterestButton
                    eventId={core.id}
                    userId={userId}
                    userInterest={myInterest}
                    hideGoing={isTicketed(core.admission_type)}
                    onChange={(status) => {
                      applyMyInterest(status);
                      reconcileAfterWrite();
                    }}
                  />
                </View>
                <Pressable
                  onPress={() => openShare({ eventId: core.id, title: core.title })}
                  accessibilityRole="button"
                  accessibilityLabel="Share"
                  className="items-center justify-center rounded-xl border border-white/10 bg-white/5 px-4 active:opacity-70">
                  <Share2 size={16} color="#F2F2F5" />
                </Pressable>
              </View>
            )}

            {!isPast && core.external_url ? (
              isTicketed(core.admission_type) ? (
                <Pressable
                  onPress={() => handleGetTicketsPress(core.external_url!)}
                  className="rounded-xl bg-[#3B7DD8] py-3 active:opacity-80">
                  <Text className="text-center text-sm font-semibold text-white">
                    {isSignupSource(core.source) ? 'Sign up ↗' : 'Get tickets ↗'}
                  </Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => Linking.openURL(core.external_url!)}
                  className="rounded-xl border border-white/10 py-2.5 active:opacity-70">
                  <Text className="text-center text-sm font-semibold text-[#8E8E98]">
                    View on source site ↗
                  </Text>
                </Pressable>
              )
            ) : null}

            {/* Firm-commit chip — ticketed events only, hidden when already
                Going. Elevated (with contextual copy) if the user tapped
                "Get tickets" on this event; plain otherwise. */}
            {!isPast && isTicketed(core.admission_type) && myInterest !== 'going' ? (
              <View className="gap-1.5">
                {nudgeElevated ? (
                  <Text className="text-xs font-medium text-[#8E8E98]">
                    {isSignupSource(core.source) ? 'Signed up? Mark yourself going.' : 'Got your ticket? Mark yourself going.'}
                  </Text>
                ) : null}
                <Pressable
                  onPress={handleMarkGoing}
                  // Amber outline = the same "still to confirm" mark as the dot on
                  // the My Plans calendar; shown only while you're Interested, so
                  // it disappears with the chip once you mark Going.
                  className={`flex-row items-center justify-center gap-1.5 self-start rounded-full px-3 py-1.5 ${
                    nudgeElevated
                      ? 'border border-emerald-500 bg-emerald-600'
                      : myInterest === 'interested'
                        ? 'border-2 border-[#F59E0B] bg-[#F59E0B]/10 active:bg-[#F59E0B]/20'
                        : 'border border-white/15 bg-white/5 active:bg-white/10'
                  }`}>
                  <Check
                    size={14}
                    color={nudgeElevated ? '#fff' : myInterest === 'interested' ? '#F59E0B' : '#8E8E98'}
                    strokeWidth={2.5}
                  />
                  <Text
                    className={`text-xs font-semibold ${
                      nudgeElevated ? 'text-white' : myInterest === 'interested' ? 'text-[#F59E0B]' : 'text-[#8E8E98]'
                    }`}>
                    {nudgeElevated ? "I'm going" : "Got tickets? I'm going"}
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {core.cover_image_url ? (
              <View className="overflow-hidden rounded-2xl bg-white/5" style={{ aspectRatio: 16 / 9 }}>
                <Image
                  source={{ uri: core.cover_image_url }}
                  style={{ width: '100%', height: '100%' }}
                  contentFit="cover"
                  transition={200}
                />
              </View>
            ) : null}

            {core.description ? (
              <View className="gap-2">
                <Text className="text-xs font-semibold uppercase tracking-wider text-[#52525C]">
                  About
                </Text>
                <Text className="text-sm leading-relaxed text-[#F2F2F5]">{core.description}</Text>
              </View>
            ) : null}

            {core.creator ? (
              <View className="gap-2">
                <Text className="text-xs font-semibold uppercase tracking-wider text-[#52525C]">
                  Hosted by
                </Text>
                <Pressable
                  onPress={() =>
                    core.creator &&
                    openFriend(core.creator.id, { name: core.creator.name, profilePhotoUrl: core.creator.profile_photo_url })
                  }
                  className="self-start rounded-xl border border-white/8 bg-[#080D16] px-3 py-2.5 active:bg-white/5">
                  <FriendRow
                    name={core.creator.name}
                    profilePhotoUrl={core.creator.profile_photo_url}
                  />
                </Pressable>
              </View>
            ) : null}

            <Pressable
              onPress={() => {
                const subject = `Report event: ${core.title}`;
                const body = `Event ID: ${core.id}\n\nPlease describe the issue:\n`;
                Linking.openURL(
                  `mailto:cngerard1@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
                );
              }}
              className="mt-2 flex-row items-center justify-center gap-1.5 py-2 active:opacity-60">
              <Flag size={12} color="#52525C" />
              <Text className="text-xs text-[#52525C]">Report this event</Text>
            </Pressable>
          </View>
        ) : null}
      </BottomSheetScrollView>
    </>
  );
}
