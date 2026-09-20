// Body of the friend-detail bottom sheet. Two shapes depending on relation:
//   - Direct friend: two tabs — Events (their Going/Interested) and Chart
//     (their event fingerprint).
//   - Not yet friend (FoF, stranger, pending): single Chart view, plus a
//     Send/Accept-request button and a mutuals card at the top.
// Data is fetched on mount (event_interests + friendships + get_mutual_friends
// RPC for the non-friend case).

import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { Image } from 'expo-image';
import { Ban, Flag, X } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, Text, View } from 'react-native';

import { useEventSheet } from '@/components/events/event-sheet-context';
import type { FriendSheetHint } from '@/components/friends/friend-sheet-context';
import ChartContent, { loadChart, type ChartData } from '@/components/profile/chart-view';
import { useSession } from '@/lib/auth';
import { describeFriendship, lookupFriendship, sendFriendRequest } from '@/lib/friend-requests';
import { STATUS_COLORS } from '@/lib/status-colors';
import { supabase } from '@/lib/supabase';

type Profile = {
  id: string;
  name: string;
  bio: string | null;
  profile_photo_url: string | null;
};

type EventRow = {
  id: string;
  title: string;
  date: string;
  venue_name: string | null;
  borough: string | null;
  external_url: string | null;
  status: 'going' | 'interested';
};

type MutualFriend = {
  id: string;
  name: string;
  profile_photo_url: string | null;
};

type RequestStatus = 'none' | 'sent' | { received: string };

type Tab = 'events' | 'chart';

function Avatar({ name, photoUrl, size }: { name: string; photoUrl: string | null; size: number }) {
  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 2 }}
      className="items-center justify-center overflow-hidden border border-white/10 bg-white/10">
      {photoUrl ? (
        <Image source={{ uri: photoUrl }} style={{ width: size, height: size }} />
      ) : (
        <Text style={{ fontSize: size * 0.42, color: '#8E8E98', fontWeight: '700' }}>
          {name.charAt(0).toUpperCase()}
        </Text>
      )}
    </View>
  );
}

function EventList({ events, onEventPress }: { events: EventRow[]; onEventPress: (id: string, e: EventRow) => void }) {
  return (
    <View className="gap-2">
      {events.map((event) => (
        <Pressable
          key={event.id}
          onPress={() => onEventPress(event.id, event)}
          className="rounded-xl border border-white/8 bg-[#080D16] px-4 py-3 active:bg-white/5">
          <Text className="text-sm font-semibold text-[#F2F2F5]">{event.title}</Text>
          <Text className="mt-0.5 text-xs text-[#8E8E98]">
            {new Date(event.date).toLocaleDateString('en-US', {
              weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
            })}
          </Text>
          <Text className="text-xs text-[#52525C]">
            {event.venue_name || event.borough || 'Location TBA'}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

type Props = {
  friendId: string;
  /** Name + photo the opener already had; paints the header before any fetch. */
  hint?: FriendSheetHint;
  onClose: () => void;
  onOpenFriend: (id: string, hint?: FriendSheetHint) => void;
};

export default function FriendDetailContent({ friendId, hint, onClose, onOpenFriend }: Props) {
  const { session } = useSession();
  const { openEvent, bumpRefresh } = useEventSheet();
  const myId = session?.user.id;

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(() =>
    hint ? { id: friendId, name: hint.name, bio: null, profile_photo_url: hint.profilePhotoUrl } : null
  );
  const [isDirectFriend, setIsDirectFriend] = useState(false);
  const [going, setGoing] = useState<EventRow[]>([]);
  const [interested, setInterested] = useState<EventRow[]>([]);
  const [mutuals, setMutuals] = useState<MutualFriend[]>([]);
  const [chart, setChart] = useState<ChartData | null>(null);
  const [requestStatus, setRequestStatus] = useState<RequestStatus>('none');
  const [sending, setSending] = useState(false);
  const [tab, setTab] = useState<Tab>('events');

  const load = useCallback(async () => {
    if (!myId) return;
    setLoading(true);
    setLoadError(null);
    setTab('events');

    let profileRow: Profile | null;
    let friendship: Awaited<ReturnType<typeof lookupFriendship>>;
    try {
      const [profileRes, friendshipRes] = await Promise.all([
        supabase.from('users').select('id, name, bio, profile_photo_url').eq('id', friendId).maybeSingle(),
        lookupFriendship(myId, friendId),
      ]);
      if (profileRes.error) throw new Error(profileRes.error.message);
      profileRow = (profileRes.data as Profile | null) ?? null;
      friendship = friendshipRes;
    } catch (e) {
      // Shown under the header with a retry; never fall through to the
      // "stranger" layout on a failed read.
      setLoadError(e instanceof Error ? e.message : 'Failed to load');
      setLoading(false);
      return;
    }

    if (!profileRow) {
      setProfile(null);
      setLoading(false);
      return;
    }
    setProfile(profileRow as Profile);

    const direct = friendship?.status === 'accepted';
    setIsDirectFriend(direct);

    // Chart loads for everyone (direct friend, FoF, stranger). Top-crew is
    // skipped since RLS on friendships hides other users' friend lists.
    const chartPromise = loadChart(friendId);

    if (direct) {
      // Upcoming only, soonest first: a past Going is history, not a plan,
      // and opening one from here let a friend RSVP to it (2026-09-19).
      const { data: interestsData } = await supabase
        .from('event_interests')
        .select('status, event:events(id,title,date,venue_name,borough,external_url)')
        .eq('user_id', friendId)
        .is('event.hidden_at', null)
        .gte('event.date', new Date().toISOString());

      type Row = { status: string; event: (Omit<EventRow, 'status'>) | null };
      const events = ((interestsData ?? []) as unknown as Row[])
        .filter((r) => r.event !== null)
        .map((r) => ({ ...(r.event as Omit<EventRow, 'status'>), status: r.status as 'going' | 'interested' }))
        .sort((a, b) => a.date.localeCompare(b.date));

      setGoing(events.filter((e) => e.status === 'going'));
      setInterested(events.filter((e) => e.status === 'interested'));
      setMutuals([]);
    } else {
      // Non-friend: also load mutuals + request status alongside chart.
      const { data: mutualsRes } = await supabase.rpc('get_mutual_friends', { target_user_id: friendId });
      const mutualIds = ((mutualsRes ?? []) as { user_id: string }[]).map((r) => r.user_id);
      if (mutualIds.length > 0) {
        const { data: mutualProfiles } = await supabase
          .from('users')
          .select('id, name, profile_photo_url')
          .in('id', mutualIds);
        setMutuals((mutualProfiles ?? []) as MutualFriend[]);
      } else {
        setMutuals([]);
      }
      setGoing([]);
      setInterested([]);

      const rel = describeFriendship(friendship, myId);
      setRequestStatus(
        rel?.status === 'received' ? { received: rel.friendshipId } : rel?.status === 'already_pending' ? 'sent' : 'none'
      );
    }

    setChart(await chartPromise);
    setLoading(false);
  }, [friendId, myId]);

  useEffect(() => {
    load();
  }, [load]);

  async function sendRequest() {
    if (!myId) return;
    setSending(true);
    const result = await sendFriendRequest(myId, friendId);
    setSending(false);
    if (result.status === 'sent' || result.status === 'already_pending') setRequestStatus('sent');
    else if (result.status === 'received') setRequestStatus({ received: result.friendshipId });
    else if (result.status === 'already_friends') await load();
    else if (result.status === 'error') Alert.alert("Couldn't send request", result.message);
  }

  async function handleBlock() {
    if (!myId || !profile) return;
    const { error } = await supabase
      .from('user_blocks')
      .insert({ blocker_id: myId, blocked_id: profile.id });
    if (error) return;
    // Any existing friendship stays in the DB but the pair is now excluded
    // from each other's friend-graph queries (updated RPCs). Bumping refresh
    // makes map + feeds re-fetch and drop this user from view.
    bumpRefresh();
    onClose();
  }

  async function acceptRequest(friendshipId: string) {
    if (!myId) return;
    setSending(true);
    await supabase
      .from('friendships')
      .update({ status: 'accepted', accepted_at: new Date().toISOString() })
      .eq('id', friendshipId)
      .eq('addressee_id', myId);
    setSending(false);
    await load();
    // Bump so the Atlas map's friend feed refetches with the new friend's
    // RSVPs. Without this, the map stays stale until app relaunch.
    bumpRefresh();
  }

  const isMe = myId === friendId;
  const firstName = profile?.name?.split(' ')[0] ?? 'They';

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
        {!profile ? (
          loading ? (
            <View className="mt-8 items-center py-8">
              <ActivityIndicator color="#8E8E98" />
            </View>
          ) : (
            <View className="mt-8 items-center py-8">
              <Text className="text-sm text-[#F2F2F5]">User not found.</Text>
            </View>
          )
        ) : (
          <View className="gap-6">
            <View className="gap-3">
              <View className="flex-row items-center gap-4 pr-10">
                <Avatar name={profile.name} photoUrl={profile.profile_photo_url} size={64} />
                <View className="min-w-0 flex-1">
                  <Text className="text-xl font-bold text-[#F2F2F5]">{profile.name}</Text>
                </View>
              </View>
              {profile.bio ? (
                <Text className="text-sm text-[#8E8E98]">{profile.bio}</Text>
              ) : null}
            </View>

            {loadError ? (
              <View className="items-center gap-3 py-6">
                <Text className="text-center text-sm text-[#8E8E98]">Couldn&apos;t load this profile.</Text>
                <Pressable onPress={load} className="rounded-xl border border-white/10 px-4 py-2 active:opacity-70">
                  <Text className="text-sm font-medium text-[#F2F2F5]">Retry</Text>
                </Pressable>
              </View>
            ) : loading ? (
              // Header is already up (from the hint or a previous load); only
              // the relation-dependent body waits on the fetches.
              <View className="items-center py-8">
                <ActivityIndicator color="#8E8E98" />
              </View>
            ) : isMe ? (
              <Text className="py-4 text-center text-sm text-[#52525C]">This is you.</Text>
            ) : isDirectFriend ? (
              <>
                {/* Tabs — Events + Chart */}
                <View className="flex-row gap-1 border-b border-white/10 pb-2">
                  {(['events', 'chart'] as const).map((t) => {
                    const selected = tab === t;
                    return (
                      <Pressable
                        key={t}
                        onPress={() => setTab(t)}
                        className={`flex-1 items-center rounded-lg px-3 py-2 ${selected ? 'bg-white/8' : ''}`}>
                        <Text className={`text-sm font-semibold ${selected ? 'text-[#F2F2F5]' : 'text-[#52525C]'}`}>
                          {t === 'events' ? 'Events' : 'Chart'}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {tab === 'events' ? (
                  going.length === 0 && interested.length === 0 ? (
                    <Text className="py-8 text-center text-sm text-[#52525C]">
                      {profile.name} has no upcoming events.
                    </Text>
                  ) : (
                    <View className="gap-6">
                      {going.length > 0 ? (
                        <View className="gap-3">
                          <View className="flex-row items-center gap-2">
                            <View style={{ backgroundColor: STATUS_COLORS.going, width: 8, height: 8, borderRadius: 4 }} />
                            <Text className="text-xs font-semibold uppercase tracking-wider text-[#52525C]">
                              Going ({going.length})
                            </Text>
                          </View>
                          <EventList events={going} onEventPress={(id, ev) => openEvent(id, {
                            title: ev.title, date: ev.date, venueName: ev.venue_name, externalUrl: ev.external_url,
                          })} />
                        </View>
                      ) : null}
                      {interested.length > 0 ? (
                        <View className="gap-3">
                          <View className="flex-row items-center gap-2">
                            <View style={{ backgroundColor: STATUS_COLORS.interested, width: 8, height: 8, borderRadius: 4 }} />
                            <Text className="text-xs font-semibold uppercase tracking-wider text-[#52525C]">
                              Interested ({interested.length})
                            </Text>
                          </View>
                          <EventList events={interested} onEventPress={(id, ev) => openEvent(id, {
                            title: ev.title, date: ev.date, venueName: ev.venue_name, externalUrl: ev.external_url,
                          })} />
                        </View>
                      ) : null}
                    </View>
                  )
                ) : chart ? (
                  <ChartContent data={chart} displayName={firstName} header="compact" />
                ) : (
                  <View className="items-center py-8">
                    <ActivityIndicator color="#8E8E98" />
                  </View>
                )}
              </>
            ) : (
              // Non-friend view: request button + mutuals + Chart (no tabs).
              <>
                {requestStatus === 'none' ? (
                  <Pressable
                    onPress={sendRequest}
                    disabled={sending}
                    className="rounded-xl bg-[#3B7DD8] px-4 py-2.5 active:opacity-80 disabled:opacity-40">
                    {sending ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <Text className="text-center text-sm font-semibold text-white">Send friend request</Text>
                    )}
                  </Pressable>
                ) : requestStatus === 'sent' ? (
                  <Text className="text-center text-sm text-[#52525C]">Request sent</Text>
                ) : (
                  <Pressable
                    onPress={() => acceptRequest(requestStatus.received)}
                    disabled={sending}
                    className="rounded-xl bg-[#3B7DD8] px-4 py-2.5 active:opacity-80 disabled:opacity-40">
                    <Text className="text-center text-sm font-semibold text-white">Accept request</Text>
                  </Pressable>
                )}

                <View className="rounded-xl border border-white/8 bg-[#080D16] px-4 py-3">
                  <Text className="text-[10px] font-semibold uppercase tracking-wider text-[#52525C]">
                    Mutual friends ({mutuals.length})
                  </Text>
                  {mutuals.length === 0 ? (
                    <Text className="mt-2 text-sm text-[#52525C]">No friends in common yet.</Text>
                  ) : (
                    <View className="mt-3 gap-2">
                      {mutuals.map((m) => (
                        <Pressable
                          key={m.id}
                          onPress={() => onOpenFriend(m.id, { name: m.name, profilePhotoUrl: m.profile_photo_url })}
                          className="flex-row items-center gap-3">
                          <Avatar name={m.name} photoUrl={m.profile_photo_url} size={32} />
                          <Text className="text-sm font-medium text-[#F2F2F5]">{m.name}</Text>
                        </Pressable>
                      ))}
                    </View>
                  )}
                </View>

                {chart ? (
                  <ChartContent data={chart} displayName={firstName} header="compact" />
                ) : (
                  <View className="items-center py-8">
                    <ActivityIndicator color="#8E8E98" />
                  </View>
                )}
              </>
            )}

            {!isMe ? (
              <View className="mt-4 flex-row items-center justify-between border-t border-white/8 pt-3">
                <Pressable
                  onPress={() => {
                    const subject = `Report user: ${profile.name}`;
                    const body = `User ID: ${profile.id}\n\nPlease describe the issue:\n`;
                    Linking.openURL(
                      `mailto:cngerard1@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
                    );
                  }}
                  className="flex-row items-center gap-1.5 py-2 active:opacity-60">
                  <Flag size={12} color="#52525C" />
                  <Text className="text-xs text-[#52525C]">Report</Text>
                </Pressable>
                <Pressable
                  onPress={() =>
                    Alert.alert(
                      `Block ${profile.name}?`,
                      "You won't see each other's profiles, events, or activity anymore. You can unblock later from Settings.",
                      [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Block', style: 'destructive', onPress: handleBlock },
                      ],
                    )
                  }
                  className="flex-row items-center gap-1.5 py-2 active:opacity-60">
                  <Ban size={12} color="#8E8E98" />
                  <Text className="text-xs text-[#8E8E98]">Block user</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        )}
      </BottomSheetScrollView>
    </>
  );
}
