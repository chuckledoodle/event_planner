// Series sheet body. Shows series header (name, venue, cadence) and a
// scrollable list of occurrences — each row is a date+time + a compact
// RSVP toggle. RSVP changes call bumpRefresh on the event sheet so
// Discover / My Plans refetch and reflect the change.

import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import EventInterestButton from './event-interest-button';
import { useEventSheet } from './event-sheet-context';
import type { SeriesSheetHint } from './series-sheet-context';
import { useSession } from '@/lib/auth';
import { isTicketed } from '@/lib/sources';
import { supabase } from '@/lib/supabase';

function formatRowDate(iso: string): string {
  const d = new Date(iso);
  const day = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `${day} · ${time}`;
}

type Props = {
  seriesId: string;
  hint: SeriesSheetHint;
  onClose: () => void;
};

export default function SeriesSheetContent({ seriesId: _seriesId, hint, onClose }: Props) {
  const { session } = useSession();
  const { bumpRefresh } = useEventSheet();
  const userId = session?.user.id;

  const [interestMap, setInterestMap] = useState<Record<string, 'going' | 'interested'>>({});

  useEffect(() => {
    if (!userId) return;
    const eventIds = hint.occurrences.map((o) => o.id);
    if (eventIds.length === 0) return;
    supabase
      .from('event_interests')
      .select('event_id, status')
      .eq('user_id', userId)
      .in('event_id', eventIds)
      .then(({ data }) => {
        const map: Record<string, 'going' | 'interested'> = {};
        for (const row of (data ?? []) as { event_id: string; status: 'going' | 'interested' }[]) {
          map[row.event_id] = row.status;
        }
        setInterestMap(map);
      });
  }, [userId, hint.occurrences]);

  if (!userId) return null;

  return (
    <View className="flex-1">
      <View className="flex-row items-start justify-between px-5 pb-3 pt-1">
        <View className="flex-1 pr-3">
          <Text className="text-lg font-semibold text-[#F2F2F5]">{hint.name}</Text>
          {hint.venueName ? (
            <Text className="mt-0.5 text-xs text-[#8E8E98]" numberOfLines={2}>
              {hint.venueName}
            </Text>
          ) : null}
          {hint.cadence ? (
            <Text className="mt-1 text-[11px] text-[#52525C]" numberOfLines={2}>
              {hint.cadence}
            </Text>
          ) : null}
        </View>
        <Pressable onPress={onClose} hitSlop={8} className="p-1">
          <X size={18} color="#8E8E98" />
        </Pressable>
      </View>

      <View className="border-t border-white/5" />

      <BottomSheetScrollView contentContainerStyle={{ paddingTop: 4, paddingBottom: 32 }}>
        {hint.occurrences.map((occ) => (
          <View
            key={occ.id}
            className="flex-row items-center justify-between border-b border-white/[0.04] px-5 py-3">
            <Text className="flex-1 pr-3 text-sm text-[#F2F2F5]">
              {formatRowDate(occ.date)}
            </Text>
            <EventInterestButton
              eventId={occ.id}
              userId={userId}
              userInterest={interestMap[occ.id] ?? null}
              variant="icons"
              horizontal
              hideGoing={isTicketed(occ.admission_type)}
              onChange={() => {
                bumpRefresh();
              }}
            />
          </View>
        ))}
      </BottomSheetScrollView>
    </View>
  );
}
