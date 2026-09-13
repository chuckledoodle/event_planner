// Profile > Chart: the record behind the fingerprint. Every past RSVP of the
// signed-in user, newest first, grouped by month, with the status dot (green
// Going, blue Interested). Self-only by decision (2026-09-13): friends keep
// the summary on the friend sheet, not the list.

import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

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

/** Past RSVPs (both statuses), newest first. */
export async function loadHistory(userId: string): Promise<PastPlan[]> {
  const { data } = await supabase
    .from('event_interests')
    .select('status, event:events(id,title,date,venue_name,external_url)')
    .eq('user_id', userId)
    .lt('event.date', new Date().toISOString())
    .order('event(date)', { ascending: false });
  type Row = { status: 'going' | 'interested'; event: { id: string; title: string; date: string; venue_name: string | null; external_url: string | null } | null };
  return ((data ?? []) as unknown as Row[])
    .filter((r) => r.event !== null)
    .map((r) => ({
      eventId: r.event!.id,
      title: r.event!.title,
      date: r.event!.date,
      venueName: r.event!.venue_name,
      externalUrl: r.event!.external_url,
      status: r.status,
    }));
}

function monthLabel(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

const PAGE = 20;

export default function HistoryList({ items }: { items: PastPlan[] }) {
  const { openEvent } = useEventSheet();
  // Newest PAGE rows first; "Show more" reveals the rest in PAGE steps so a
  // long history isn't one endless scroll under the chart.
  const [visible, setVisible] = useState(PAGE);
  if (items.length === 0) return null;
  const shown = items.slice(0, visible);

  const groups: { label: string; items: PastPlan[] }[] = [];
  for (const item of shown) {
    const label = monthLabel(item.date);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(item);
    else groups.push({ label, items: [item] });
  }

  return (
    <View className="mt-8 gap-6">
      <Text className="text-xs font-semibold uppercase tracking-wider text-[#52525C]">History</Text>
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
      {items.length > visible ? (
        <Pressable
          onPress={() => setVisible((v) => v + PAGE)}
          className="items-center rounded-xl border border-white/10 bg-white/5 px-4 py-3 active:opacity-70">
          <Text className="text-sm font-medium text-[#F2F2F5]">Show more ({items.length - visible} earlier)</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
