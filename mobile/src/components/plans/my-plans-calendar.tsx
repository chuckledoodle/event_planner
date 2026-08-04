// Month-grid calendar for My Plans. Tap a day-cell event to expand its detail
// card below; tap the card title to open the global event sheet.

import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import EventInterestButton from '@/components/events/event-interest-button';
import { useEventSheet } from '@/components/events/event-sheet-context';
import { formatTime, toLocalKey } from '@/lib/calendar-utils';
import { supabase } from '@/lib/supabase';

export type MyPlanEvent = {
  eventId: string;
  title: string;
  date: string;
  venueName: string | null;
  borough: string | null;
  externalUrl: string | null;
  source: string;
  status: 'going' | 'interested';
};

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

type Props = {
  events: MyPlanEvent[];
  userId: string;
  onChange: () => void;
};

function buildByDate(events: MyPlanEvent[]): Map<string, MyPlanEvent[]> {
  const map = new Map<string, MyPlanEvent[]>();
  for (const e of events) {
    const key = toLocalKey(e.date);
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(e);
  }
  return map;
}

function EventDetail({
  event,
  userId,
  onChange,
  onClose,
}: {
  event: MyPlanEvent;
  userId: string;
  onChange: () => void;
  onClose: () => void;
}) {
  const { openEvent } = useEventSheet();
  const isPast = new Date(event.date) < new Date();

  async function remove() {
    await supabase.from('event_interests').delete().eq('user_id', userId).eq('event_id', event.eventId);
    onClose();
    onChange();
  }

  return (
    <View className="mt-4 rounded-xl border border-white/10 bg-[#162030] p-4">
      <View className="flex-row items-start justify-between gap-3">
        <Pressable
          onPress={() =>
            openEvent(event.eventId, {
              title: event.title,
              date: event.date,
              venueName: event.venueName,
              externalUrl: event.externalUrl,
              myInterest: event.status,
            })
          }
          className="flex-1">
          <Text className="text-sm font-semibold text-[#F2F2F5]">
            {event.title} <Text className="text-[#8E8E98]">↗</Text>
          </Text>
          <Text className="mt-0.5 text-xs text-[#8E8E98]">
            {new Date(event.date).toLocaleDateString('en-US', {
              weekday: 'short', month: 'short', day: 'numeric',
              hour: 'numeric', minute: '2-digit',
            })}
          </Text>
          <Text className="text-xs text-[#52525C]">
            {event.venueName || event.borough || 'Location TBA'}
            {event.venueName && event.borough ? ` · ${event.borough}` : ''}
          </Text>
        </Pressable>
        <View
          className={`rounded-full px-2 py-1 ${
            event.status === 'going' ? 'bg-emerald-600/20' : 'bg-[#3B7DD8]/10'
          }`}>
          <Text
            className={`text-[10px] font-semibold ${
              event.status === 'going' ? 'text-emerald-300' : 'text-[#3B7DD8]'
            }`}>
            {event.status === 'going' && isPast ? '✓ Went' : event.status}
          </Text>
        </View>
      </View>

      <View className="mt-3">
        <EventInterestButton
          eventId={event.eventId}
          userId={userId}
          userInterest={event.status}
          onChange={onChange}
          disabled={isPast}
        />
      </View>

      <Pressable
        onPress={remove}
        className="mt-2 rounded-xl border border-white/10 px-3 py-2 active:opacity-70">
        <Text className="text-center text-xs font-semibold text-[#52525C]">Remove from my plans</Text>
      </Pressable>
    </View>
  );
}

export default function MyPlansCalendar({ events, userId, onChange }: Props) {
  const today = useMemo(() => new Date(), []);
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [selected, setSelected] = useState<MyPlanEvent | null>(null);

  const byDate = useMemo(() => buildByDate(events), [events]);
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  function prevMonth() {
    if (month === 0) { setYear((y) => y - 1); setMonth(11); } else setMonth((m) => m - 1);
    setSelected(null);
  }
  function nextMonth() {
    if (month === 11) { setYear((y) => y + 1); setMonth(0); } else setMonth((m) => m + 1);
    setSelected(null);
  }

  const dateKey = (d: number) =>
    `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const isToday = (d: number) =>
    d === today.getDate() && month === today.getMonth() && year === today.getFullYear();

  const cells: (number | null)[] = [
    ...Array<null>(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <View>
      <View className="flex-row items-center justify-between">
        <Pressable onPress={prevMonth} hitSlop={10} className="rounded-lg p-1.5">
          <Text className="text-lg leading-none text-[#8E8E98]">‹</Text>
        </Pressable>
        <Text className="text-sm font-semibold text-[#F2F2F5]">
          {MONTHS[month]} {year}
        </Text>
        <Pressable onPress={nextMonth} hitSlop={10} className="rounded-lg p-1.5">
          <Text className="text-lg leading-none text-[#8E8E98]">›</Text>
        </Pressable>
      </View>

      <View className="mt-3 flex-row">
        {DAYS.map((d) => (
          <View key={d} className="flex-1 items-center pb-1">
            <Text className="text-[11px] font-medium text-[#52525C]">{d}</Text>
          </View>
        ))}
      </View>

      <View className="flex-row flex-wrap overflow-hidden rounded-xl border-l border-t border-white/6">
        {cells.map((day, i) => {
          if (day === null) {
            return (
              <View
                key={`e${i}`}
                style={{ width: `${100 / 7}%`, minHeight: 68 }}
                className="border-r border-b border-white/6 bg-white/[0.01]"
              />
            );
          }

          const dayEvents = byDate.get(dateKey(day)) ?? [];

          return (
            <View
              key={day}
              style={{ width: `${100 / 7}%`, minHeight: 84 }}
              className="border-r border-b border-white/6 p-1">
              <View
                className={`h-5 w-5 items-center justify-center rounded-full ${
                  isToday(day) ? 'bg-[#3B7DD8]' : ''
                }`}>
                <Text
                  className={`text-[10px] ${
                    isToday(day) ? 'font-bold text-white' : 'text-[#8E8E98]'
                  }`}>
                  {day}
                </Text>
              </View>
              <View className="mt-1 gap-0.5">
                {dayEvents.slice(0, 2).map((event) => {
                  const isSelected = selected?.eventId === event.eventId;
                  return (
                    <Pressable
                      key={event.eventId}
                      onPress={() => setSelected(isSelected ? null : event)}
                      className={`rounded-md px-1 py-0.5 ${
                        event.status === 'going' ? 'bg-emerald-600/80' : 'bg-[#3B7DD8]/15'
                      } ${isSelected ? 'border border-white/30' : ''}`}>
                      <Text
                        numberOfLines={2}
                        className={`text-[9px] font-medium leading-tight ${
                          event.status === 'going' ? 'text-white' : 'text-[#3B7DD8]'
                        }`}>
                        {event.title}
                      </Text>
                      <Text
                        className={`text-[8px] ${
                          event.status === 'going' ? 'text-white/70' : 'text-[#3B7DD8]/70'
                        }`}>
                        {formatTime(event.date)}
                      </Text>
                    </Pressable>
                  );
                })}
                {dayEvents.length > 2 ? (
                  <Text className="px-0.5 text-[9px] text-[#52525C]">
                    +{dayEvents.length - 2} more
                  </Text>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>

      {selected ? (
        <EventDetail
          event={selected}
          userId={userId}
          onChange={onChange}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </View>
  );
}
