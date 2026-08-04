// My Plans — user's upcoming RSVPs. Second tab after Friends map.

import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useEventSheet } from '@/components/events/event-sheet-context';
import MyPlansCalendar, { MyPlanEvent } from '@/components/plans/my-plans-calendar';
import { useSession } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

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
  } | null;
};

export default function MyPlansScreen() {
  const { session } = useSession();
  const router = useRouter();
  const { refreshKey } = useEventSheet();
  const userId = session?.user.id;

  const [events, setEvents] = useState<MyPlanEvent[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!userId) return;
    const { data } = await supabase
      .from('event_interests')
      .select('status, event:events(id,title,date,venue_name,borough,external_url,source)')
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
        status: r.status as 'going' | 'interested',
      }));
    setEvents(plans);
  }, [userId]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  if (!userId) return null;

  return (
    <SafeAreaView className="flex-1 bg-[#080D16]">
      <ScrollView
        contentContainerClassName="px-6 pt-4 pb-12"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#8E8E98" />
        }>
        {events === null ? (
          <View className="mt-16 items-center">
            <ActivityIndicator color="#8E8E98" />
          </View>
        ) : events.length === 0 ? (
          <View className="mt-16 items-center gap-2">
            <Text className="text-sm font-medium text-[#F2F2F5]">No plans yet</Text>
            <Text className="text-center text-xs text-[#52525C]">
              Mark events as Going or Interested from the Friends map or Explore, and they&apos;ll appear here.
            </Text>
            <Pressable
              onPress={() => router.push('/')}
              className="mt-4 rounded-xl bg-[#3B7DD8] px-5 py-2.5 active:opacity-80">
              <Text className="text-sm font-semibold text-white">Open Friends map</Text>
            </Pressable>
          </View>
        ) : (
          <View className="mt-6">
            <MyPlansCalendar events={events} userId={userId} onChange={load} />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
