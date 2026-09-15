// Compact card for Discover's horizontal-scrolling grid. Kept narrow so
// several cards fit visually across the screen. Picture is intentionally
// small — many events won't have one, so text does the heavy lifting.
// Inline RSVP (horizontal icon pair) lets the user Going / Interested
// without opening the sheet first.

import { Image } from 'expo-image';
import { Pressable, Text, View } from 'react-native';

import EventInterestButton from '@/components/events/event-interest-button';
import { useEventSheet } from '@/components/events/event-sheet-context';
import { classifyEvent, getCategoryMeta } from '@/lib/event-categories';
import type { ExploreEvent } from '@/lib/explore-feed';
import { isTicketed } from '@/lib/sources';

const CARD_WIDTH = 160;
const COVER_HEIGHT = 56;

// Compact "when" label: "Today · 7:00 PM", "Tuesday · 6:30 PM" for events
// this week, "Aug 22 · 8:00 PM" for anything a week+ out. Time always shown
// so users see it on the card without opening the sheet. Day and time are
// New York local (events are NYC), not the device timezone.
const NYC_TZ = 'America/New_York';
const nycDayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: NYC_TZ }); // YYYY-MM-DD

function nycDayOffset(iso: string): number {
  const [ey, em, ed] = nycDayFmt.format(new Date(iso)).split('-').map(Number);
  const [ty, tm, td] = nycDayFmt.format(new Date()).split('-').map(Number);
  return Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(ty, tm - 1, td)) / 86_400_000);
}

function formatEventDateTime(iso: string): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: NYC_TZ });
  const offset = nycDayOffset(iso);
  let day: string;
  if (offset === 0) day = 'Today';
  else if (offset === 1) day = 'Tomorrow';
  else if (offset < 7) day = d.toLocaleDateString('en-US', { weekday: 'long', timeZone: NYC_TZ });
  else day = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: NYC_TZ });

  return `${day} · ${time}`;
}

type Props = {
  event: ExploreEvent;
  userId: string;
  userInterest: 'going' | 'interested' | null;
  onInterestChange: (eventId: string, status: 'going' | 'interested' | null) => void;
};

export default function DiscoverCard({ event, userId, userInterest, onInterestChange }: Props) {
  const { openEvent } = useEventSheet();
  const meta = getCategoryMeta(
    event.category ?? classifyEvent({ title: event.title, venueName: event.venue_name, source: event.source }),
  );
  const CategoryIcon = meta.icon;

  const dateLabel = formatEventDateTime(event.date);

  return (
    <View
      style={{ width: CARD_WIDTH }}
      className="overflow-hidden rounded-xl border border-white/8 bg-[#0F1523]">
      <Pressable
        onPress={() =>
          openEvent(event.id, {
            title: event.title,
            date: event.date,
            venueName: event.venue_name,
            externalUrl: event.external_url,
            source: event.source,
            admissionType: event.admission_type,
            myInterest: userInterest,
          })
        }
        className="active:opacity-80">
        <View style={{ width: '100%', height: COVER_HEIGHT, backgroundColor: meta.color }}>
          {event.cover_image_url ? (
            <Image
              source={{ uri: event.cover_image_url }}
              style={{ width: '100%', height: '100%' }}
              contentFit="cover"
              transition={150}
            />
          ) : (
            <View className="flex-1 items-center justify-center">
              <CategoryIcon size={20} color="#fff" strokeWidth={2} />
            </View>
          )}
        </View>
        <View className="gap-0.5 px-2.5 pt-2">
          <Text className="text-[13px] font-semibold text-[#F2F2F5]" numberOfLines={2}>
            {event.title}
          </Text>
          <Text className="text-[10px] text-[#8E8E98]" numberOfLines={1}>
            {dateLabel}
          </Text>
          <Text className="text-[10px] text-[#52525C]" numberOfLines={1}>
            {event.venue_name || event.neighborhood || 'NYC'}
          </Text>
        </View>
      </Pressable>
      <View className="items-center px-2.5 pb-2 pt-1.5">
        <EventInterestButton
          eventId={event.id}
          userId={userId}
          userInterest={userInterest}
          variant="icons"
          horizontal
          hideGoing={isTicketed(event.admission_type)}
          onChange={(status) => onInterestChange(event.id, status)}
        />
      </View>
    </View>
  );
}
