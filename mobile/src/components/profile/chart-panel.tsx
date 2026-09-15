// Profile > Chart tab. Thin wrapper around the shared ChartContent — this
// screen's job is fetching data for the logged-in user + scroll/refresh
// plumbing. Actual rendering lives in chart-view.tsx so friend-detail can
// reuse it inside its bottom sheet.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';

import ChartContent, { loadChart, type ChartData } from './chart-view';
import HistoryList, { loadHistory, type PastPlan } from './history-list';
import { useSession } from '@/lib/auth';

export default function ChartPanel() {
  const { session, profile } = useSession();
  const userId = session?.user.id;

  const [data, setData] = useState<ChartData | null>(null);
  const [history, setHistory] = useState<PastPlan[]>([]);
  const [historyHasMore, setHistoryHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!userId) return;
    // Top-crew is the only section that requires the viewer to be party to
    // the target's friendships. Enable it only when viewing self.
    const [result, past] = await Promise.all([loadChart(userId, { withTopCrew: true }), loadHistory(userId, 0)]);
    setData(result);
    setHistory(past.items);
    setHistoryHasMore(past.hasMore);
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  async function loadMoreHistory() {
    if (!userId || loadingMore) return;
    setLoadingMore(true);
    const next = await loadHistory(userId, history.length);
    setHistory((prev) => [...prev, ...next.items]);
    setHistoryHasMore(next.hasMore);
    setLoadingMore(false);
  }

  // The chart sits above History, so with the keyboard up the search box and
  // its results were hidden. On focus, scroll History's heading to the top;
  // the keyboard inset (below) makes that reachable even with few rows.
  const scrollRef = useRef<ScrollView>(null);
  const historyY = useRef(0);
  function scrollHistoryToTop() {
    // Small delay so the keyboard inset is applied before we scroll.
    setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, historyY.current - 8), animated: true }), 50);
  }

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
      ref={scrollRef}
      contentContainerClassName="px-6 pt-2 pb-12"
      // iOS: grow the bottom inset by the keyboard height so the list can
      // scroll clear of it; drag-to-dismiss so results stay reachable.
      automaticallyAdjustKeyboardInsets
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#8E8E98" />}>
      <ChartContent data={data} displayName={displayName} header="full" />
      <View onLayout={(e) => { historyY.current = e.nativeEvent.layout.y; }}>
        <HistoryList
          userId={userId}
          items={history}
          hasMore={historyHasMore}
          loadingMore={loadingMore}
          onLoadMore={loadMoreHistory}
          onSearchFocus={scrollHistoryToTop}
        />
      </View>
    </ScrollView>
  );
}
