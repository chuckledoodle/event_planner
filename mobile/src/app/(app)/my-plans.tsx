// My Plans — user's upcoming RSVPs (Calendar) + events shared with them
// (Shared with me). Second tab in the bottom nav after Atlas.

import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Check, X } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';

import AtlasBackground from '@/components/atlas-background';
import { useEventSheet } from '@/components/events/event-sheet-context';
import MyPlansCalendar, { MyPlanEvent } from '@/components/plans/my-plans-calendar';
import { useSession } from '@/lib/auth';
import { isTicketed } from '@/lib/sources';
import { supabase } from '@/lib/supabase';
import { STATUS_COLORS } from '@/lib/status-colors';

type Tab = 'calendar' | 'shared';

type PlanRow = {
  status: string;
  event: {
    id: string;
    title: string;
    date: string;
    venue_name: string | null;
    borough: string | null;
    external_url: string | null;
    source: string;
    admission_type: 'walk_in' | 'reserve' | 'ticket_paid' | 'pwyw' | 'door' | null;
    cancelled_at: string | null;
    hidden_at: string | null;
  } | null;
};

type SharedRow = {
  id: string;
  created_at: string;
  read_at: string | null;
  sender: { id: string; name: string; profile_photo_url: string | null } | null;
  event: {
    id: string;
    title: string;
    date: string;
    venue_name: string | null;
    borough: string | null;
    external_url: string | null;
    source: string;
  } | null;
};

type SharedItem = {
  shareId: string;
  sharedAt: string;
  isUnread: boolean;
  senderName: string;
  senderPhotoUrl: string | null;
  event: NonNullable<SharedRow['event']>;
};

export default function MyPlansScreen() {
  const { session } = useSession();
  const router = useRouter();
  const { openEvent, refreshKey, bumpRefresh } = useEventSheet();
  const userId = session?.user.id;

  const [tab, setTab] = useState<Tab>('calendar');
  // A share-notification tap deep-links here with ?tab=shared.
  const params = useLocalSearchParams<{ tab?: string }>();
  useEffect(() => {
    if (params.tab === 'shared' || params.tab === 'calendar') setTab(params.tab);
  }, [params.tab]);
  const [events, setEvents] = useState<MyPlanEvent[] | null>(null);
  const [shared, setShared] = useState<SharedItem[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // Whether to skip the "Dismiss share?" confirmation. Persisted per user
  // once they choose "Dismiss & don't ask again".
  const [skipDismissConfirm, setSkipDismissConfirm] = useState(false);

  useEffect(() => {
    if (!userId) return;
    AsyncStorage.getItem(`share_dismiss_confirm_skip:${userId}`).then((v) => {
      if (v === 'true') setSkipDismissConfirm(true);
    });
  }, [userId]);

  const loadEvents = useCallback(async () => {
    if (!userId) return;
    const { data } = await supabase
      .from('event_interests')
      .select('status, event:events(id,title,date,venue_name,borough,external_url,source,admission_type,cancelled_at,hidden_at)')
      .eq('user_id', userId)
      .order('event(date)', { ascending: true });

    const plans: MyPlanEvent[] = ((data ?? []) as unknown as PlanRow[])
      .filter((r) => r.event !== null)
      .map((r) => ({
        eventId: r.event!.id,
        title: r.event!.title,
        date: r.event!.date,
        venueName: r.event!.venue_name,
        borough: r.event!.borough,
        externalUrl: r.event!.external_url,
        source: r.event!.source,
        admissionType: r.event!.admission_type,
        cancelledAt: r.event!.cancelled_at,
        hiddenAt: r.event!.hidden_at,
        status: r.status as 'going' | 'interested',
      }));
    setEvents(plans);
  }, [userId]);

  const loadShared = useCallback(async () => {
    if (!userId) return;
    const { data } = await supabase
      .from('event_shares')
      .select(
        'id, created_at, read_at, sender:users!sender_id(id,name,profile_photo_url), event:events(id,title,date,venue_name,borough,external_url,source)',
      )
      .eq('recipient_id', userId)
      .order('created_at', { ascending: false });

    const items: SharedItem[] = ((data ?? []) as unknown as SharedRow[])
      .filter((r) => r.event !== null && r.sender !== null)
      .map((r) => ({
        shareId: r.id,
        sharedAt: r.created_at,
        isUnread: r.read_at === null,
        senderName: r.sender!.name,
        senderPhotoUrl: r.sender!.profile_photo_url,
        event: r.event!,
      }));
    setShared(items);
  }, [userId]);

  useEffect(() => {
    loadEvents();
    loadShared();
  }, [loadEvents, loadShared, refreshKey]);

  // Realtime: any change to my share inbox → refetch. Keeps the list fresh
  // while I'm looking at it (no pull-to-refresh required when a friend
  // shares while I'm on this screen).
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`shares-list:${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'event_shares',
          filter: `recipient_id=eq.${userId}`,
        },
        () => loadShared(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, loadShared]);

  // The screen's realtime subscription only runs while this tab is mounted,
  // so shares that arrive while the user is elsewhere (e.g. a push they then
  // tap through) aren't reflected yet. Refetch on focus so the list is always
  // current when the user lands here.
  useFocusEffect(
    useCallback(() => {
      loadShared();
    }, [loadShared]),
  );

  async function onRefresh() {
    setRefreshing(true);
    await Promise.all([loadEvents(), loadShared()]);
    setRefreshing(false);
  }

  async function dismissShare(shareId: string) {
    // Optimistic — remove from local state first, roll back on error.
    const prev = shared;
    setShared((s) => (s ?? []).filter((x) => x.shareId !== shareId));
    const { error } = await supabase.from('event_shares').delete().eq('id', shareId);
    if (error) {
      setShared(prev);
      return;
    }
    // Bump so the tab-bar badge re-fetches its unread count.
    bumpRefresh();
  }

  // First time, confirm the dismiss and offer to stop asking. After the user
  // opts out, dismiss immediately with no prompt.
  function confirmDismissShare(shareId: string, senderName: string) {
    if (skipDismissConfirm) {
      dismissShare(shareId);
      return;
    }
    Alert.alert(
      'Dismiss share?',
      `You won't see this shared event from ${senderName} again. You can still find the event on the map or via search.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Dismiss', style: 'destructive', onPress: () => dismissShare(shareId) },
        {
          text: "Dismiss & don't ask again",
          style: 'destructive',
          onPress: () => {
            setSkipDismissConfirm(true);
            if (userId) {
              AsyncStorage.setItem(`share_dismiss_confirm_skip:${userId}`, 'true').catch(() => {});
            }
            dismissShare(shareId);
          },
        },
      ],
    );
  }

  async function markShareRead(shareId: string) {
    // Optimistic flip locally, then persist. Roll back on error so the
    // badge count stays accurate.
    setShared((s) =>
      (s ?? []).map((x) => (x.shareId === shareId ? { ...x, isUnread: false } : x)),
    );
    const { error } = await supabase
      .from('event_shares')
      .update({ read_at: new Date().toISOString() })
      .eq('id', shareId)
      .is('read_at', null); // no-op if already read; avoids racing writes
    if (error) {
      setShared((s) =>
        (s ?? []).map((x) => (x.shareId === shareId ? { ...x, isUnread: true } : x)),
      );
      return;
    }
    bumpRefresh();
  }

  if (!userId) return null;

  const sharedCount = shared?.length ?? 0;

  return (
    <SafeAreaView className="flex-1 bg-[#080D16]">
      <AtlasBackground />
      <View className="px-6 pt-4">
        <View className="flex-row gap-1 rounded-xl border border-white/10 bg-white/5 p-1">
          <TabButton
            label="Calendar"
            selected={tab === 'calendar'}
            onPress={() => setTab('calendar')}
          />
          <TabButton
            label={sharedCount > 0 ? `Shared with me (${sharedCount})` : 'Shared with me'}
            selected={tab === 'shared'}
            onPress={() => setTab('shared')}
          />
        </View>
      </View>

      <ScrollView
        contentContainerClassName="px-6 pt-4 pb-12"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#8E8E98" />
        }>
        {tab === 'calendar' ? (
          <CalendarPane events={events} router={router} userId={userId} onChange={loadEvents} />
        ) : (
          <SharedPane
            shared={shared}
            onOpen={(item) => {
              if (item.isUnread) markShareRead(item.shareId);
              openEvent(item.event.id, {
                title: item.event.title,
                date: item.event.date,
                venueName: item.event.venue_name,
                externalUrl: item.event.external_url,
              });
            }}
            onDismiss={confirmDismissShare}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function TabButton({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      className={`flex-1 items-center rounded-lg px-3 py-2 ${selected ? 'bg-[#3B7DD8]' : ''}`}>
      <Text
        numberOfLines={1}
        className={`text-xs font-semibold ${selected ? 'text-white' : 'text-[#8E8E98]'}`}>
        {label}
      </Text>
    </Pressable>
  );
}

function CalendarPane({
  events,
  router,
  userId,
  onChange,
}: {
  events: MyPlanEvent[] | null;
  router: ReturnType<typeof useRouter>;
  userId: string;
  onChange: () => Promise<void>;
}) {
  if (events === null) {
    return (
      <View className="mt-16 items-center">
        <ActivityIndicator color="#8E8E98" />
      </View>
    );
  }
  if (events.length === 0) {
    return (
      <View className="mt-16 items-center gap-2">
        <Text className="text-sm font-medium text-[#F2F2F5]">No plans yet</Text>
        <Text className="text-center text-xs text-[#52525C]">
          Mark events as Going or Interested from the Atlas map or Explore, and they&apos;ll appear here.
        </Text>
        <Pressable
          onPress={() => router.push('/')}
          className="mt-4 rounded-xl bg-[#3B7DD8] px-5 py-2.5 active:opacity-80">
          <Text className="text-sm font-semibold text-white">Open Atlas</Text>
        </Pressable>
      </View>
    );
  }

  // Ticket-pending list: events I marked Interested that require a ticket
  // AND haven't been upgraded to Going yet AND are still upcoming.
  const now = Date.now();
  const ticketPending = events.filter(
    (e) =>
      e.status === 'interested' &&
      isTicketed(e.admissionType) &&
      new Date(e.date).getTime() >= now,
  );

  return (
    <View className="mt-6 gap-6">
      {ticketPending.length > 0 ? (
        <TicketPendingSection events={ticketPending} userId={userId} onChange={onChange} />
      ) : null}
      <MyPlansCalendar events={events} />
    </View>
  );
}

function TicketPendingSection({
  events,
  userId,
  onChange,
}: {
  events: MyPlanEvent[];
  userId: string;
  onChange: () => Promise<void>;
}) {
  const [pending, setPending] = useState<Set<string>>(() => new Set());

  async function markGoing(eventId: string) {
    setPending((s) => new Set(s).add(eventId));
    const { error } = await supabase
      .from('event_interests')
      .upsert({ user_id: userId, event_id: eventId, status: 'going' }, { onConflict: 'user_id,event_id' });
    if (!error) await onChange();
    setPending((s) => { const n = new Set(s); n.delete(eventId); return n; });
  }

  return (
    <View className="gap-2">
      <Text className="text-xs font-semibold uppercase tracking-wider text-[#52525C]">
        Ticket pending ({events.length})
      </Text>
      <View className="gap-2">
        {events.map((e) => {
          const dateLabel = new Date(e.date).toLocaleDateString('en-US', {
            weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
          });
          return (
            <View
              key={e.eventId}
              className="flex-row items-center gap-2 rounded-xl border border-white/8 bg-[#0F1523] px-3 py-2.5">
              <View className="flex-1 gap-0.5">
                <Text numberOfLines={1} className="text-sm font-semibold text-[#F2F2F5]">
                  {e.title}
                </Text>
                <Text className="text-[11px] text-[#8E8E98]">{dateLabel}</Text>
                {e.venueName ? (
                  <Text numberOfLines={1} className="text-[11px] text-[#52525C]">
                    {e.venueName}
                  </Text>
                ) : null}
              </View>
              <Pressable
                onPress={() => markGoing(e.eventId)}
                disabled={pending.has(e.eventId)}
                className="flex-row items-center gap-1 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 active:bg-white/10 disabled:opacity-40">
                <Check size={12} color="#8E8E98" strokeWidth={2.5} />
                <Text className="text-[11px] font-semibold text-[#8E8E98]">I&apos;m going</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function SharedPane({
  shared,
  onOpen,
  onDismiss,
}: {
  shared: SharedItem[] | null;
  onOpen: (item: SharedItem) => void;
  onDismiss: (shareId: string, senderName: string) => void;
}) {
  if (shared === null) {
    return (
      <View className="mt-16 items-center">
        <ActivityIndicator color="#8E8E98" />
      </View>
    );
  }
  if (shared.length === 0) {
    return (
      <View className="mt-16 items-center gap-2 px-4">
        <Text className="text-2xl">📩</Text>
        <Text className="text-sm font-medium text-[#F2F2F5]">Nothing shared yet</Text>
        <Text className="text-center text-xs text-[#52525C]">
          When a friend shares an event with you, it&apos;ll show up here.
        </Text>
      </View>
    );
  }
  return (
    <View className="mt-4 gap-2">
      {shared.map((item) => (
        <SharedEventRow key={item.shareId} item={item} onOpen={onOpen} onDismiss={onDismiss} />
      ))}
    </View>
  );
}

function SharedEventRow({
  item,
  onOpen,
  onDismiss,
}: {
  item: SharedItem;
  onOpen: (item: SharedItem) => void;
  onDismiss: (shareId: string, senderName: string) => void;
}) {
  const dateLabel = new Date(item.event.date).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

  return (
    <View
      className={`flex-row items-stretch overflow-hidden rounded-xl border ${
        item.isUnread ? 'border-[#3B7DD8]/40 bg-[#3B7DD8]/8' : 'border-white/8 bg-[#0F1523]'
      }`}>
      <Pressable
        onPress={() => onOpen(item)}
        className="flex-1 flex-row items-start gap-2.5 px-4 py-3 active:opacity-70">
        <View style={{ paddingTop: 5 }}>
          {item.isUnread ? (
            <View
              style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: STATUS_COLORS.interested,
              }}
            />
          ) : (
            <View style={{ width: 8, height: 8 }} />
          )}
        </View>
        <View className="flex-1 gap-1">
          <Text
            className={`text-sm ${item.isUnread ? 'font-bold' : 'font-semibold'} text-[#F2F2F5]`}
            numberOfLines={1}>
            {item.event.title}
          </Text>
          <Text className="text-xs text-[#8E8E98]">{dateLabel}</Text>
          <Text className="text-xs text-[#52525C]" numberOfLines={1}>
            {item.event.venue_name || item.event.borough || 'Location TBA'}
          </Text>
          <View className="mt-1.5 flex-row items-center gap-1.5">
            {item.senderPhotoUrl ? (
              <Image
                source={{ uri: item.senderPhotoUrl }}
                style={{ width: 16, height: 16, borderRadius: 8 }}
              />
            ) : (
              <View className="h-4 w-4 items-center justify-center rounded-full bg-white/10">
                <Text className="text-[9px] font-semibold text-[#8E8E98]">
                  {item.senderName.charAt(0).toUpperCase()}
                </Text>
              </View>
            )}
            <Text className="text-[11px] text-[#8E8E98]">
              Shared by {item.senderName}
            </Text>
          </View>
        </View>
      </Pressable>
      <Pressable
        onPress={() => onDismiss(item.shareId, item.senderName)}
        hitSlop={8}
        className="items-center justify-center border-l border-white/8 px-4 active:bg-white/5">
        <X size={16} color="#52525C" />
      </Pressable>
    </View>
  );
}
