// Reusable date / datetime field with the native iOS picker.
//
// Renders a tappable pill showing the current value formatted for humans.
// On tap opens a modal with the native picker + Done + Cancel buttons.
// Value goes in and out as ISO-like strings so parent state stays plain
// serializable (dateFrom/dateTo = 'YYYY-MM-DD', datetime = 'YYYY-MM-DDTHH:MM')
// to match the shapes the loaders + Supabase already expect.
//
// Requires @react-native-community/datetimepicker (native module) — added
// to app.json plugins by expo install; needs a rebuild for a build that
// doesn't already include it.

import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Calendar } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Platform, Pressable, Text, View } from 'react-native';

type Mode = 'date' | 'datetime';

type Props = {
  mode: Mode;
  /** For 'date': YYYY-MM-DD. For 'datetime': YYYY-MM-DDTHH:MM. */
  value: string | null | undefined;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  minimumDate?: Date;
  maximumDate?: Date;
};

function formatDateForDisplay(d: Date, mode: Mode): string {
  return mode === 'date'
    ? d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
    : d.toLocaleString(undefined, {
        weekday: 'short', month: 'short', day: 'numeric',
        hour: 'numeric', minute: '2-digit',
      });
}

function serialize(d: Date, mode: Mode): string {
  if (mode === 'date') {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  // datetime — YYYY-MM-DDTHH:MM (local time, no timezone suffix)
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day}T${h}:${min}`;
}

// The native picker visually clamps a value outside [minimumDate, maximumDate]
// but only reports a change when the user scrolls, so an unclamped draft would
// commit the stale (out-of-range) date on Done. Clamp up front instead.
function clamp(d: Date, min?: Date, max?: Date): Date {
  if (min && d < min) return min;
  if (max && d > max) return max;
  return d;
}

function shortDate(d: Date): string {
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function isToday(d: Date): boolean {
  const now = new Date();
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
}

function describeRange(min?: Date, max?: Date): string | null {
  if (!min && !max) return null;
  const from = min ? (isToday(min) ? 'Today' : shortDate(min)) : null;
  const to = max ? shortDate(max) : null;
  if (from && to) return `${from} through ${to}`;
  if (from) return `From ${from}`;
  return `Up to ${to}`;
}

function parse(value: string | null | undefined): Date {
  if (!value) return new Date();
  // Both 'YYYY-MM-DD' and 'YYYY-MM-DDTHH:MM' parse via Date constructor.
  // For date-only strings, Date treats them as UTC midnight; wrap to avoid
  // a day-shift on the visible calendar for negative-UTC-offset users.
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(value + 'T00:00:00');
  }
  const d = new Date(value);
  return isNaN(d.getTime()) ? new Date() : d;
}

export default function DateTimeField({
  mode,
  value,
  onChange,
  placeholder = mode === 'date' ? 'Pick a date' : 'Pick date & time',
  minimumDate,
  maximumDate,
}: Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Date>(() => clamp(parse(value), minimumDate, maximumDate));

  function openPicker() {
    setDraft(clamp(parse(value), minimumDate, maximumDate));
    setOpen(true);
  }

  function commit() {
    // Belt and braces: the native picker reports clamped values, but never
    // let anything outside the bounds be committed regardless.
    onChange(serialize(clamp(draft, minimumDate, maximumDate), mode));
    setOpen(false);
  }

  function cancel() {
    setOpen(false);
  }

  function handleChange(_e: DateTimePickerEvent, nextDate?: Date) {
    if (nextDate) setDraft(nextDate);
  }

  const displayValue = value ? formatDateForDisplay(parse(value), mode) : placeholder;
  const hasValue = Boolean(value);
  // Spell the bounds out so the wheel's snap-back is never a mystery, e.g.
  // "Today through Sep 9, 2027".
  const rangeHint = describeRange(minimumDate, maximumDate);

  return (
    <>
      <Pressable
        onPress={openPicker}
        className="flex-row items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-3 active:opacity-70">
        <Calendar size={14} color="#8E8E98" />
        <Text className={`text-sm ${hasValue ? 'text-[#F2F2F5]' : 'text-[#52525C]'}`}>
          {displayValue}
        </Text>
      </Pressable>

      <Modal visible={open} transparent animationType="slide" onRequestClose={cancel}>
        <Pressable onPress={cancel} className="flex-1 justify-end bg-black/50">
          <Pressable onPress={(e) => e.stopPropagation()} className="rounded-t-3xl border-t border-white/10 bg-[#0F1523] pb-8 pt-3">
            <View className="mb-2 items-center">
              <View className="h-1 w-10 rounded-full bg-white/20" />
            </View>
            <View className="flex-row items-center justify-between px-5 py-2">
              <Pressable onPress={cancel} hitSlop={10}>
                <Text className="text-sm text-[#8E8E98]">Cancel</Text>
              </Pressable>
              <Text className="text-sm font-semibold text-[#F2F2F5]">
                {mode === 'date' ? 'Pick date' : 'Pick date & time'}
              </Text>
              <Pressable onPress={commit} hitSlop={10}>
                <Text className="text-sm font-semibold text-[#3B7DD8]">Done</Text>
              </Pressable>
            </View>
            {rangeHint ? (
              <Text className="px-5 pb-1 text-center text-xs text-[#8E8E98]">{rangeHint}</Text>
            ) : null}
            <View className="items-center px-5 py-3">
              <DateTimePicker
                value={draft}
                mode={mode}
                // Wheel on iOS (Chuck's preference over the inline calendar).
                // It snaps back when spun past a bound; the range line above
                // the wheel says what the bounds are, and commit() clamps.
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                onChange={handleChange}
                minimumDate={minimumDate}
                maximumDate={maximumDate}
                themeVariant="dark"
                textColor="#F2F2F5"
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
