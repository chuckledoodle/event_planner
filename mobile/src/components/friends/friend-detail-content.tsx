// Body of the friend-detail bottom sheet. Two views depending on relation:
//   - Direct friend: bio + their Going / Interested event lists
//   - Not yet friend: bio + mutuals + top-neighborhoods/venues + send-request
// Data is fetched on mount (event_interests + friendships + get_mutual_friends
// RPC for the non-friend case).
//
// Uses plain RN Pressable throughout — gorhom TouchableOpacity swallowed taps.

import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { Image } from 'expo-image';
import { X } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { useEventSheet } from '@/components/events/event-sheet-context';
import InterestBarChart from '@/components/friends/interest-bar-chart';
import { useSession } from '@/lib/auth';
import { aggregatePastGoingInterests, type InterestEventRow } from '@/lib/interest-stats';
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
  onClose: () => void;
  onOpenFriend: (id: string) => void;
};

export default function FriendDetailContent({ friendId, onClose, onOpenFriend }: Props) {
  const { session } = useSession();
  const { openEvent } = useEventSheet();
  const myId = session?.user.id;

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isDirectFriend, setIsDirectFriend] = useState(false);
  const [going, setGoing] = useState<EventRow[]>([]);
  const [interested, setInterested] = useState<EventRow[]>([]);
  const [mutuals, setMutuals] = useState<MutualFriend[]>([]);
  const [byNeighborhood, setByNeighborhood] = useState<{ name: string; count: number }[]>([]);
  const [byVenue, setByVenue] = useState<{ name: string; count: number }[]>([]);
  const [requestStatus, setRequestStatus] = useState<RequestStatus>('none');
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    if (!myId) return;
    setLoading(true);

    const [{ data: profileRow }, { data: friendship }] = await Promise.all([
      supabase.from('users').select('id, name, bio, profile_photo_url').eq('id', friendId).maybeSingle(),
      supabase
        .from('friendships')
        .select('id, status, requester_id')
        .or(`and(requester_id.eq.${myId},addressee_id.eq.${friendId}),and(requester_id.eq.${friendId},addressee_id.eq.${myId})`)
        .maybeSingle(),
    ]);

    if (!profileRow) {
      setProfile(null);
      setLoading(false);
      return;
    }
    setProfile(profileRow as Profile);

    const direct = friendship?.status === 'accepted';
    setIsDirectFriend(direct);

    if (direct) {
      // Direct friend view: fetch their going + interested events.
      const { data: interestsData } = await supabase
        .from('event_interests')
        .select('status, event:events(id,title,date,venue_name,borough,external_url)')
        .eq('user_id', friendId);

      type Row = { status: string; event: (Omit<EventRow, 'status'>) | null };
      const events = ((interestsData ?? []) as unknown as Row[])
        .filter((r) => r.event !== null)
        .map((r) => ({ ...(r.event as Omit<EventRow, 'status'>), status: r.status as 'going' | 'interested' }))
        .sort((a, b) => b.date.localeCompare(a.date));

      setGoing(events.filter((e) => e.status === 'going'));
      setInterested(events.filter((e) => e.status === 'interested'));
    } else {
      // Non-friend view: mutuals + stats + request status.
      // Mutuals via existing SECURITY DEFINER RPC (RLS hides target's
      // friendships from us, RPC bypasses).
      const [{ data: mutualsRes }, { data: statsRes }] = await Promise.all([
        supabase.rpc('get_mutual_friends', { target_user_id: friendId }),
        supabase
          .from('event_interests')
          .select('event:events(date,neighborhood,borough,venue_name)')
          .eq('user_id', friendId)
          .eq('status', 'going'),
      ]);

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

      const { byNeighborhood: nb, byVenue: vn } = aggregatePastGoingInterests(
        (statsRes ?? []) as unknown as InterestEventRow[]
      );
      setByNeighborhood(nb.slice(0, 8));
      setByVenue(vn.slice(0, 8));

      if (friendship?.status === 'pending') {
        setRequestStatus(friendship.requester_id === myId ? 'sent' : { received: friendship.id });
      } else {
        setRequestStatus('none');
      }
    }

    setLoading(false);
  }, [friendId, myId]);

  useEffect(() => {
    load();
  }, [load]);

  async function sendRequest() {
    if (!myId) return;
    setSending(true);
    const { error } = await supabase
      .from('friendships')
      .insert({ requester_id: myId, addressee_id: friendId, status: 'pending' });
    setSending(false);
    if (!error) setRequestStatus('sent');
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
  }

  const isMe = myId === friendId;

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
        {loading ? (
          <View className="mt-8 items-center py-8">
            <ActivityIndicator color="#8E8E98" />
          </View>
        ) : !profile ? (
          <View className="mt-8 items-center py-8">
            <Text className="text-sm text-[#F2F2F5]">User not found.</Text>
          </View>
        ) : (
          <View className="gap-6">
            <View className="flex-row items-center gap-4 pr-10">
              <Avatar name={profile.name} photoUrl={profile.profile_photo_url} size={64} />
              <View className="min-w-0 flex-1">
                <Text className="text-xl font-bold text-[#F2F2F5]">{profile.name}</Text>
                {profile.bio ? (
                  <Text className="mt-1 text-sm text-[#8E8E98]">{profile.bio}</Text>
                ) : null}
              </View>
            </View>

            {isMe ? (
              <Text className="py-4 text-center text-sm text-[#52525C]">This is you.</Text>
            ) : isDirectFriend ? (
              <>
                {going.length === 0 && interested.length === 0 ? (
                  <Text className="py-8 text-center text-sm text-[#52525C]">
                    {profile.name} hasn&apos;t marked any events yet.
                  </Text>
                ) : (
                  <>
                    {going.length > 0 ? (
                      <View className="gap-3">
                        <View className="flex-row items-center gap-2">
                          <View style={{ backgroundColor: '#22c55e', width: 8, height: 8, borderRadius: 4 }} />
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
                          <View style={{ backgroundColor: '#3B7DD8', width: 8, height: 8, borderRadius: 4 }} />
                          <Text className="text-xs font-semibold uppercase tracking-wider text-[#52525C]">
                            Interested ({interested.length})
                          </Text>
                        </View>
                        <EventList events={interested} onEventPress={(id, ev) => openEvent(id, {
                          title: ev.title, date: ev.date, venueName: ev.venue_name, externalUrl: ev.external_url,
                        })} />
                      </View>
                    ) : null}
                  </>
                )}
              </>
            ) : (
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
                          onPress={() => onOpenFriend(m.id)}
                          className="flex-row items-center gap-3">
                          <Avatar name={m.name} photoUrl={m.profile_photo_url} size={32} />
                          <Text className="text-sm font-medium text-[#F2F2F5]">{m.name}</Text>
                        </Pressable>
                      ))}
                    </View>
                  )}
                </View>

                <InterestBarChart
                  title="Top neighborhoods"
                  groups={byNeighborhood}
                  emptyText={`${profile.name} hasn't attended any events yet.`}
                />
                <InterestBarChart
                  title="Top venues"
                  groups={byVenue}
                  emptyText={`${profile.name} hasn't attended any events yet.`}
                />
              </>
            )}
          </View>
        )}
      </BottomSheetScrollView>
    </>
  );
}
