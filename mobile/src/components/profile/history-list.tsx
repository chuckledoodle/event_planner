// Profile > Chart: the record behind the fingerprint. Every past RSVP of the
// signed-in user, newest first, grouped by month, with the status dot (green
// Going, blue Interested). Self-only by decision (2026-09-13): friends keep
// the summary on the friend sheet, not the list.

import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';

import { useEventSheet } from '@/components/events/event-sheet-context';
import { STATUS_COLORS } from '@/lib/status-colors';
import { supabase } from '@/lib/supabase';

export type PastPlan = {
  eventId: string;
  title: string;
  date: string;
  venueName: string | null;
  externalUrl: string | null;
  status: 'going' | 'interested';
};

export const HISTORY_PAGE = 20;

/** One page of past RSVPs (both statuses), newest first. `!inner` makes the
 *  date filter apply to the rows themselves, so offsets page correctly. */
export async function loadHistory(userId: string, offset = 0): Promise<{ items: PastPlan[]; hasMore: boolean }> {
  const { data } = await supabase
    .from('event_interests')
    .select('status, event:events!inner(id,title,date,venue_name,external_url)')
    .eq('user_id', userId)
    .lt('event.date', new Date().toISOString())
    .order('event(date)', { ascending: false })
    .range(offset, offset + HISTORY_PAGE); // one extra row answers "is there more?"
  type Row = { status: 'going' | 'interested'; event: { id: string; title: string; date: string; venue_name: string | null; external_url: string | null } | null };
  const rows = ((data ?? []) as unknown as Row[]).filter((r) => r.event !== null);
  const items = rows.slice(0, HISTORY_PAGE).map((r) => ({
    eventId: r.event!.id,
    title: r.event!.title,
    date: r.event!.date,
    venueName: r.event!.venue_name,
    externalUrl: r.event!.external_url,
    status: r.status,
  }));
  return { items, hasMore: rows.length > HISTORY_PAGE };
}

/** Title search across every past RSVP, newest first. Server-side so it finds
 *  events beyond the pages already loaded. */
export async function searchHistory(userId: string, query: string): Promise<PastPlan[]> {
  const q = query.trim();
  if (!q) return [];
  const { data } = await supabase
    .from('event_interests')
    .select('status, event:events!inner(id,title,date,venue_name,external_url)')
    .eq('user_id', userId)
    .lt('event.date', new Date().toISOString())
    .ilike('event.title', `%${q.replace(/[%_]/g, '')}%`)
    .order('event(date)', { ascending: false })
    .limit(50);
  type Row = { status: 'going' | 'interested'; event: { id: string; title: string; date: string; venue_name: string | null; external_url: string | null } | null };
  return ((data ?? []) as unknown as Row[])
    .filter((r) => r.event !== null)
    .map((r) => ({ eventId: r.event!.id, title: r.event!.title, date: r.event!.date, venueName: r.event!.venue_name, externalUrl: r.event!.external_url, status: r.status }));
}

function monthLabel(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export default function HistoryList({
  userId,
  items,
  hasMore,
  loadingMore,
  onLoadMore,
  onSearchFocus,
}: {
  userId: string;
  items: PastPlan[];
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  // Fired when the search box takes focus so the scroll wrapper can bring
  // the History section up above the keyboard.
  onSearchFocus?: () => void;
}) {
  const { openEvent } = useEventSheet();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PastPlan[] | null>(null);
  const [searching, setSearching] = useState(false);
  const searchSeq = useRef(0);

  // Debounced title search across all past RSVPs; empty query = the paged list.
  useEffect(() => {
    const q = query.trim();
    if (!q) { setResults(null); setSearching(false); return; }
    setSearching(true);
    const seq = ++searchSeq.current;
    const t = setTimeout(async () => {
      const found = await searchHistory(userId, q);
      if (seq === searchSeq.current) { setResults(found); setSearching(false); }
    }, 300);
    return () => clearTimeout(t);
  }, [query, userId]);

  // Nothing to show and no search in progress: hide the whole section.
  if (items.length === 0 && !query) return null;

  const searchMode = query.trim().length > 0;
  const list = searchMode ? (results ?? []) : items;

  const groups: { label: string; items: PastPlan[] }[] = [];
  for (const item of list) {
    const label = monthLabel(item.date);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(item);
    else groups.push({ label, items: [item] });
  }

  return (
    <View className="mt-8 gap-6">
      <Text className="text-xs font-semibold uppercase tracking-wider text-[#52525C]">History</Text>
      <View className="flex-row items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3">
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search by event name"
          placeholderTextColor="#52525C"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          onFocus={onSearchFocus}
          className="flex-1 py-2 text-[14px] text-[#F2F2F5]"
        />
        {query.length > 0 ? (
          <Pressable onPress={() => setQuery('')} hitSlop={8}>
            <Text className="text-sm text-[#8E8E98]">✕</Text>
          </Pressable>
        ) : null}
      </View>
      {groups.map((g) => (
        <View key={g.label} className="gap-2">
          <Text className="text-xs font-medium text-[#8E8E98]">{g.label}</Text>
          {g.items.map((e) => (
            <Pressable
              key={e.eventId}
              onPress={() => openEvent(e.eventId, { title: e.title, date: e.date, venueName: e.venueName, externalUrl: e.externalUrl, myInterest: e.status })}
              className="flex-row items-center gap-3 rounded-xl border border-white/8 bg-[#080D16] px-4 py-3 active:bg-white/5">
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: STATUS_COLORS[e.status] }} />
              <View className="min-w-0 flex-1">
                <Text numberOfLines={1} className="text-sm font-semibold text-[#F2F2F5]">{e.title}</Text>
                <Text className="text-xs text-[#52525C]">
                  {new Date(e.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                  {e.venueName ? ` · ${e.venueName}` : ''}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      ))}
      {searchMode ? (
        searching ? (
          <View className="items-center py-3"><ActivityIndicator color="#8E8E98" /></View>
        ) : list.length === 0 ? (
          <Text className="py-3 text-center text-sm text-[#52525C]">No past events named “{query.trim()}”.</Text>
        ) : null
      ) : hasMore ? (
        <Pressable
          onPress={onLoadMore}
          disabled={loadingMore}
          className="items-center rounded-xl border border-white/10 bg-white/5 px-4 py-3 active:opacity-70 disabled:opacity-50">
          <Text className="text-sm font-medium text-[#F2F2F5]">{loadingMore ? 'Loading…' : 'Show earlier'}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
