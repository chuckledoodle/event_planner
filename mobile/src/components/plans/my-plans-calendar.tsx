// Month-grid calendar for My Plans. Tap a day-cell event to open the global
// event sheet (RSVP, remove, share all live in that sheet — no intermediate
// detail card needed).

import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

import { STATUS_COLORS } from '@/lib/status-colors';

import { useEventSheet } from '@/components/events/event-sheet-context';
import { formatTime, toLocalKey } from '@/lib/calendar-utils';
import { isTicketed } from '@/lib/sources';

// Cancelled / awaiting-ticket mark on a calendar chip (see the chip JSX).
const statusDot = { width: 6, height: 6, borderRadius: 3, marginRight: 3, marginTop: 2.5 } as const;

// Interested in a ticketed event that hasn't happened yet: the chip gets a
// small amber attention mark ("something to do here, soon"), and the event
// sheet carries the "Got tickets? I'm going" prompt. Replaces the separate
// Ticket-pending list (2026-09-11); was a 🎟 emoji until 2026-09-12.
function awaitingTicket(e: MyPlanEvent, now: number): boolean {
  return e.status === 'interested' && isTicketed(e.admissionType) && new Date(e.date).getTime() >= now;
}

export type MyPlanEvent = {
  eventId: string;
  title: string;
  date: string;
  venueName: string | null;
  borough: string | null;
  externalUrl: string | null;
  source: string;
  admissionType: 'walk_in' | 'reserve' | 'ticket_paid' | 'pwyw' | 'door' | null;
  /** Feed reported the event cancelled (lifecycle; see sync migration). */
  cancelledAt: string | null;
  /** Row fell out of its feed and was swept; still shown here for RSVP history. */
  hiddenAt: string | null;
  status: 'going' | 'interested';
};

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

type Props = {
  events: MyPlanEvent[];
  /** Bumped by the parent when the tab gains focus: snap to this month. */
  focus?: { token: number; year: number; month: number };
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

export default function MyPlansCalendar({ events, focus }: Props) {
  const today = useMemo(() => new Date(), []);
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  // Reset to the focused month when the parent says the tab was re-entered.
  const [seenFocus, setSeenFocus] = useState(focus?.token ?? 0);
  if (focus && focus.token !== seenFocus) {
    setSeenFocus(focus.token);
    setYear(focus.year);
    setMonth(focus.month);
  }
  const { openEvent } = useEventSheet();
  // A busy day shows two chips + "+N more"; tapping that opens this sheet with
  // the full day's list so hidden events stay reachable.
  const [daySheet, setDaySheet] = useState<{ label: string; items: MyPlanEvent[] } | null>(null);

  // Future only (2026-09-13): the past lives on Profile > Chart > History.
  // Earlier days of the current month stay in the grid, dimmed and empty.
  const startOfToday = useMemo(() => new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime(), [today]);
  const upcoming = useMemo(() => events.filter((e) => new Date(e.date).getTime() >= startOfToday), [events, startOfToday]);
  const byDate = useMemo(() => buildByDate(upcoming), [upcoming]);
  const atCurrentMonth = year === today.getFullYear() && month === today.getMonth();
  const isPastDay = (d: number) => new Date(year, month, d).getTime() < startOfToday;
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  // Fixed at mount: "upcoming" only needs to be right to the day, and the
  // compiler lint forbids Date.now() in render.
  const [now] = useState(() => Date.now());

  function prevMonth() {
    if (atCurrentMonth) return;
    if (month === 0) { setYear((y) => y - 1); setMonth(11); } else setMonth((m) => m - 1);
  }
  function nextMonth() {
    if (month === 11) { setYear((y) => y + 1); setMonth(0); } else setMonth((m) => m + 1);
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
        <Pressable onPress={prevMonth} hitSlop={10} disabled={atCurrentMonth} className="rounded-lg p-1.5">
          <Text className={`text-lg leading-none ${atCurrentMonth ? 'text-[#2A2A33]' : 'text-[#8E8E98]'}`}>‹</Text>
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
          const past = isPastDay(day);

          return (
            <View
              key={day}
              style={{ width: `${100 / 7}%`, minHeight: 84, opacity: past ? 0.35 : 1 }}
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
                {dayEvents.slice(0, 2).map((event) => (
                  <Pressable
                    key={event.eventId}
                    onPress={() =>
                      openEvent(event.eventId, {
                        title: event.title,
                        date: event.date,
                        venueName: event.venueName,
                        externalUrl: event.externalUrl,
                        myInterest: event.status,
                      })
                    }
                    className={`rounded-md px-1 py-0.5 ${
                      event.status === 'going' ? 'bg-emerald-600/80' : 'bg-[#3B7DD8]/15'
                    }`}>
                    {/* Dots, not words, at this size: red = cancelled (the sheet
                        says so in full), amber = ticket still to buy. The dot is a
                        sibling of the title, not nested in the Text: an inline
                        View inside a 9px line box got its top clipped on iOS
                        (TestFlight, 2026-09-16). marginTop centres it on the
                        first line (leading-tight = 11.25px at 9px). */}
                    <View className="flex-row items-start">
                      {event.cancelledAt ? (
                        <View style={{ ...statusDot, backgroundColor: '#EF4444' }} />
                      ) : awaitingTicket(event, now) ? (
                        <View style={{ ...statusDot, backgroundColor: '#F59E0B' }} />
                      ) : null}
                      <Text
                        numberOfLines={2}
                        className={`flex-1 text-[9px] font-medium leading-tight ${
                          event.status === 'going' ? 'text-white' : 'text-[#3B7DD8]'
                        }`}>
                        {event.title}
                      </Text>
                    </View>
                    <Text
                      className={`text-[8px] ${
                        event.status === 'going' ? 'text-white/70' : 'text-[#3B7DD8]/70'
                      }`}>
                      {formatTime(event.date)}
                    </Text>
                  </Pressable>
                ))}
                {dayEvents.length > 2 ? (
                  <Pressable
                    onPress={() =>
                      setDaySheet({
                        label: new Date(year, month, day).toLocaleDateString('en-US', {
                          weekday: 'long', month: 'long', day: 'numeric',
                        }),
                        items: dayEvents,
                      })
                    }
                    hitSlop={6}
                    className="rounded-md px-1 py-1 active:bg-white/5">
                    <Text className="text-[9px] font-medium text-[#8E8E98]">
                      +{dayEvents.length - 2} more
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>

      <Modal
        visible={daySheet !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setDaySheet(null)}>
        <Pressable onPress={() => setDaySheet(null)} className="flex-1 justify-end bg-black/60">
          <Pressable onPress={(e) => e.stopPropagation()} className="max-h-[70%] rounded-t-3xl border-t border-white/10 bg-[#0F1523] px-5 pb-10 pt-4">
            <View className="mb-3 flex-row items-center justify-between">
              <Text className="text-base font-semibold text-[#F2F2F5]">{daySheet?.label}</Text>
              <Pressable onPress={() => setDaySheet(null)} hitSlop={10}>
                <Text className="text-sm text-[#8E8E98]">Done</Text>
              </Pressable>
            </View>
            <ScrollView className="gap-2">
              {daySheet?.items.map((e) => (
                <Pressable
                  key={e.eventId}
                  onPress={() => {
                    setDaySheet(null);
                    openEvent(e.eventId, {
                      title: e.title,
                      date: e.date,
                      venueName: e.venueName,
                      externalUrl: e.externalUrl,
                      myInterest: e.status,
                    });
                  }}
                  className="mb-2 flex-row items-center gap-3 rounded-xl border border-white/8 bg-[#080D16] px-4 py-3 active:bg-white/5">
                  <View
                    style={{
                      width: 8, height: 8, borderRadius: 4,
                      backgroundColor: e.cancelledAt ? '#EF4444' : STATUS_COLORS[e.status],
                    }}
                  />
                  <View className="min-w-0 flex-1">
                    <Text numberOfLines={1} className="text-sm font-semibold text-[#F2F2F5]">
                      {e.cancelledAt ? `Cancelled · ${e.title}` : e.title}
                    </Text>
                    <Text className="text-xs text-[#52525C]">
                      {formatTime(e.date)}{e.venueName ? ` · ${e.venueName}` : ''}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
