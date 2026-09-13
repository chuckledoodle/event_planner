// Profile > Chart tab. Thin wrapper around the shared ChartContent — this
// screen's job is fetching data for the logged-in user + scroll/refresh
// plumbing. Actual rendering lives in chart-view.tsx so friend-detail can
// reuse it inside its bottom sheet.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';

import ChartContent, { loadChart, type ChartData } from './chart-view';
import HistoryList, { loadHistory, type PastPlan } from './history-list';
import { useSession } from '@/lib/auth';

export default function ChartPanel() {
  const { session, profile } = useSession();
  const userId = session?.user.id;

  const [data, setData] = useState<ChartData | null>(null);
  const [history, setHistory] = useState<PastPlan[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!userId) return;
    // Top-crew is the only section that requires the viewer to be party to
    // the target's friendships. Enable it only when viewing self.
    const [result, past] = await Promise.all([loadChart(userId, { withTopCrew: true }), loadHistory(userId)]);
    setData(result);
    setHistory(past);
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

  return (
    <ScrollView
      contentContainerClassName="px-6 pt-2 pb-12"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#8E8E98" />}>
      <ChartContent data={data} displayName={displayName} header="full" />
      <HistoryList items={history} />
    </ScrollView>
  );
}
