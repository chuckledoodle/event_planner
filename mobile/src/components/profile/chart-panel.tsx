// Chart panel: user "identity" summary + rich breakdowns of past events.
// Deliberately punchy — the goal is a self-portrait, not a spreadsheet.
//
// Top: auto-generated "vibe" chips derived from behavior (top neighborhood,
// top category, weekend/weekday tilt, night-owl/early-bird, venue loyalty,
// neighborhood breadth). Followed by a big attended-count, then bar charts.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';

import InterestBarChart, { type BarGroup } from '@/components/friends/interest-bar-chart';
import { useSession } from '@/lib/auth';
import { classifyEvent, getCategoryMeta, type EventCategory } from '@/lib/event-categories';
import { supabase } from '@/lib/supabase';

type InterestRow = {
  status: string;
  event: {
    id: string;
    title: string;
    date: string;
    venue_name: string | null;
    neighborhood: string | null;
    borough: string | null;
    source: string | null;
  } | null;
};

type FriendshipRow = {
  requester_id: string;
  addressee_id: string;
  requester: { id: string; name: string } | null;
  addressee: { id: string; name: string } | null;
};

type OverlapRow = { user_id: string; user: { id: string; name: string } | null };

type ChartData = {
  attendedCount: number;
  upcomingCount: number;
  byNeighborhood: BarGroup[];
  byVenue: BarGroup[];
  byCategory: { name: string; count: number; color: string }[];
  topFriends: BarGroup[];
  vibeChips: string[];
};

function computeVibeChips(rows: InterestRow[]): string[] {
  const nowIso = new Date().toISOString();
  const past = rows.filter((r) => r.event && r.event.date < nowIso && r.status === 'going');
  if (past.length === 0) return [];

  // Neighborhoods
  const nbhdCounts = new Map<string, number>();
  const venueCounts = new Map<string, number>();
  const categoryCounts = new Map<EventCategory, number>();
  let weekendCount = 0;
  let weekdayCount = 0;
  let nightCount = 0;
  let dayCount = 0;

  for (const r of past) {
    const e = r.event!;
    const nb = e.neighborhood ?? e.borough;
    if (nb) nbhdCounts.set(nb, (nbhdCounts.get(nb) ?? 0) + 1);
    if (e.venue_name) venueCounts.set(e.venue_name, (venueCounts.get(e.venue_name) ?? 0) + 1);

    const cat = classifyEvent({ title: e.title, venueName: e.venue_name, source: e.source });
    categoryCounts.set(cat, (categoryCounts.get(cat) ?? 0) + 1);

    const d = new Date(e.date);
    const dow = d.getDay();
    if (dow === 0 || dow === 6) weekendCount++;
    else weekdayCount++;
    const hour = d.getHours();
    if (hour >= 20 || hour < 4) nightCount++;
    else if (hour < 16) dayCount++;
  }

  const chips: string[] = [];

  const topNbhd = [...nbhdCounts.entries()].sort((a, b) => b[1] - a[1])[0];
  if (topNbhd && topNbhd[1] >= 2) chips.push(`${topNbhd[0]} regular`);

  const topCat = [...categoryCounts.entries()].sort((a, b) => b[1] - a[1])[0];
  if (topCat && topCat[1] >= 2) {
    const label = getCategoryMeta(topCat[0]).label.toLowerCase();
    chips.push(`${label} soul`);
  }

  if (past.length >= 3 && weekendCount / past.length >= 0.5) chips.push('Weekend animal');
  else if (past.length >= 3 && weekdayCount / past.length >= 0.6) chips.push('Weekday warrior');

  if (past.length >= 3 && nightCount / past.length >= 0.5) chips.push('Night owl');
  else if (past.length >= 3 && dayCount / past.length >= 0.5) chips.push('Early bird');

  const loyalVenue = [...venueCounts.entries()].find(([, c]) => c >= 3);
  if (loyalVenue) chips.push(`Regular at ${loyalVenue[0]}`);

  if (nbhdCounts.size >= 5) chips.push('Wide net');

  return chips.slice(0, 5);
}

async function loadChart(userId: string): Promise<ChartData> {
  const nowIso = new Date().toISOString();

  const { data: interestData } = await supabase
    .from('event_interests')
    .select('status, event:events(id,title,date,venue_name,neighborhood,borough,source)')
    .eq('user_id', userId)
    .eq('status', 'going');

  const rows = ((interestData ?? []) as unknown as InterestRow[]).filter((r) => r.event !== null);
  const past = rows.filter((r) => r.event!.date < nowIso);
  const upcoming = rows.filter((r) => r.event!.date >= nowIso);

  // Neighborhood / venue / category tallies from PAST events.
  const nbhdMap = new Map<string, number>();
  const venueMap = new Map<string, number>();
  const categoryMap = new Map<EventCategory, number>();
  for (const r of past) {
    const e = r.event!;
    const nb = e.neighborhood ?? e.borough ?? 'Unknown';
    nbhdMap.set(nb, (nbhdMap.get(nb) ?? 0) + 1);
    const v = e.venue_name || 'Unknown venue';
    venueMap.set(v, (venueMap.get(v) ?? 0) + 1);
    const cat = classifyEvent({ title: e.title, venueName: e.venue_name, source: e.source });
    categoryMap.set(cat, (categoryMap.get(cat) ?? 0) + 1);
  }

  const byNeighborhood: BarGroup[] = [...nbhdMap.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
  const byVenue: BarGroup[] = [...venueMap.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
  const byCategory = [...categoryMap.entries()]
    .map(([cat, count]) => {
      const meta = getCategoryMeta(cat);
      return { name: meta.label, count, color: meta.color };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  // Top friends by past-event overlap (mirrors web /chart's third chart).
  const pastEventIds = past.map((r) => r.event!.id);
  let topFriends: BarGroup[] = [];
  if (pastEventIds.length > 0) {
    const { data: friendships } = await supabase
      .from('friendships')
      .select('requester_id, addressee_id, requester:users!requester_id(id,name), addressee:users!addressee_id(id,name)')
      .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
      .eq('status', 'accepted');

    const friendIds = ((friendships ?? []) as unknown as FriendshipRow[])
      .map((f) => (f.requester_id === userId ? f.addressee_id : f.requester_id));

    if (friendIds.length > 0) {
      const { data: overlap } = await supabase
        .from('event_interests')
        .select('user_id, user:users(id,name)')
        .in('user_id', friendIds)
        .in('event_id', pastEventIds)
        .eq('status', 'going');

      const countMap = new Map<string, { name: string; count: number }>();
      for (const r of (overlap ?? []) as unknown as OverlapRow[]) {
        const name = r.user?.name ?? 'Unknown';
        const existing = countMap.get(r.user_id);
        countMap.set(r.user_id, { name, count: (existing?.count ?? 0) + 1 });
      }
      topFriends = [...countMap.values()].sort((a, b) => b.count - a.count).slice(0, 5);
    }
  }

  const vibeChips = computeVibeChips(rows);

  return {
    attendedCount: past.length,
    upcomingCount: upcoming.length,
    byNeighborhood,
    byVenue,
    byCategory,
    topFriends,
    vibeChips,
  };
}

export default function ChartPanel() {
  const { session, profile } = useSession();
  const userId = session?.user.id;

  const [data, setData] = useState<ChartData | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!userId) return;
    const result = await loadChart(userId);
    setData(result);
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  const displayName = useMemo(() => profile?.name?.split(' ')[0] ?? 'You', [profile]);

  if (!userId) return null;
  if (!data) {
    return (
      <View className="flex-1 items-center justify-center bg-[#080D16]">
        <ActivityIndicator color="#8E8E98" />
      </View>
    );
  }

  const empty = data.attendedCount === 0;

  return (
    <ScrollView
      contentContainerClassName="px-6 pt-2 pb-12"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#8E8E98" />}>
      <View>
        <Text className="text-xs uppercase tracking-widest text-[#52525C]" style={{ fontFamily: 'Courier New' }}>
          40°42′N 74°00′W · NYC
        </Text>
        <Text className="mt-2 text-3xl font-bold text-[#F2F2F5]">{displayName}&apos;s Chart</Text>
        <Text className="mt-1 text-sm text-[#8E8E98]">Your event fingerprint.</Text>
      </View>

      {empty ? (
        <View className="mt-16 items-center gap-2">
          <Text className="text-4xl">🗺️</Text>
          <Text className="text-sm font-medium text-[#F2F2F5]">No past events yet</Text>
          <Text className="text-center text-xs text-[#52525C]">
            Mark events as Going and your Chart will fill in.
          </Text>
        </View>
      ) : (
        <>
          {data.vibeChips.length > 0 ? (
            <View className="mt-6 flex-row flex-wrap gap-2">
              {data.vibeChips.map((chip) => (
                <View
                  key={chip}
                  className="rounded-full border border-[#3B7DD8]/30 bg-[#3B7DD8]/10 px-3 py-1.5">
                  <Text className="text-xs font-semibold text-[#3B7DD8]">{chip}</Text>
                </View>
              ))}
            </View>
          ) : null}

          <View className="mt-6 flex-row gap-3">
            <View className="flex-1 items-center rounded-2xl border border-white/10 bg-[#0F1523] py-5">
              <Text className="text-4xl font-bold text-[#F2F2F5]">{data.attendedCount}</Text>
              <Text className="mt-1 text-xs uppercase tracking-wider text-[#52525C]">attended</Text>
            </View>
            <View className="flex-1 items-center rounded-2xl border border-white/10 bg-[#0F1523] py-5">
              <Text className="text-4xl font-bold text-[#F2F2F5]">{data.upcomingCount}</Text>
              <Text className="mt-1 text-xs uppercase tracking-wider text-[#52525C]">upcoming</Text>
            </View>
          </View>

          {data.byCategory.length > 0 ? (
            <View className="mt-8 gap-3">
              <Text className="text-xs font-semibold uppercase tracking-wider text-[#52525C]">
                Your taste
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {data.byCategory.map((c) => (
                  <View
                    key={c.name}
                    style={{ backgroundColor: c.color }}
                    className="rounded-full px-3 py-1.5">
                    <Text className="text-xs font-semibold text-white">
                      {c.name} · {c.count}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {data.byNeighborhood.length > 0 ? (
            <View className="mt-8">
              <InterestBarChart title="Top neighborhoods" groups={data.byNeighborhood} />
            </View>
          ) : null}

          {data.byVenue.length > 0 ? (
            <View className="mt-8">
              <InterestBarChart title="Top venues" groups={data.byVenue} />
            </View>
          ) : null}

          {data.topFriends.length > 0 ? (
            <View className="mt-8">
              <InterestBarChart title="Top crew" groups={data.topFriends} />
            </View>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}
