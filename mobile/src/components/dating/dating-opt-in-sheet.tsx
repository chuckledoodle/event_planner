// First-enable flow for Discover Date: opt in, then filters. Finishing
// saves the profile (enabled) and the parent flips its toggle on;
// dismissing at any point saves nothing and leaves the toggle off.
//
// Inputs are plain numeric fields (no picker dependency): birth year,
// then an age range. 18+ is enforced here and by a DB check.

import { X } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Dimensions, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { DISCOVER_DATE_EXPLAINER } from '@/components/dating/dating-explainer-sheet';
import {
  GENDER_OPTIONS,
  MAX_AGE,
  MIN_AGE,
  saveDatingProfile,
  type DatingProfile,
  type Gender,
} from '@/lib/dating-profile';
import { DISCOVER_DATE_LIVE } from '@/lib/features';

type Props = {
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
  userId: string;
  // Re-running the sheet (e.g. after a remove) starts from these values.
  initial?: DatingProfile | null;
};

type Step = 'opt_in' | 'filters';

// Filters step scrolls inside the card on short screens.
const FILTERS_MAX_HEIGHT = Math.round(Dimensions.get('window').height * 0.7);

const INPUT = 'rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-[16px] text-[#F2F2F5]';

export default function DatingOptInSheet({ visible, onClose, onSaved, userId, initial }: Props) {
  const [step, setStep] = useState<Step>('opt_in');
  const [birthYear, setBirthYear] = useState(initial ? String(initial.birth_year) : '');
  const [gender, setGender] = useState<Gender | null>(initial?.gender ?? null);
  const [seeking, setSeeking] = useState<Set<Gender>>(() => new Set(initial?.seeking ?? []));
  const [ageMin, setAgeMin] = useState(String(initial?.age_min ?? 25));
  const [ageMax, setAgeMax] = useState(String(initial?.age_max ?? 40));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function close() {
    setStep('opt_in');
    setError(null);
    onClose();
  }

  function toggleSeeking(g: Gender) {
    setSeeking((prev) => {
      const next = new Set(prev);
      if (next.has(g)) next.delete(g);
      else next.add(g);
      return next;
    });
  }

  async function finish() {
    const maxYear = new Date().getFullYear() - MIN_AGE;
    const year = Number(birthYear);
    const min = Number(ageMin);
    const max = Number(ageMax);
    if (!/^\d{4}$/.test(birthYear) || year < 1900 || year > maxYear) {
      return setError(`Enter the year you were born. You need to be ${MIN_AGE} or older.`);
    }
    if (!gender) return setError('Pick how you identify.');
    if (seeking.size === 0) return setError('Pick at least one option for who you want to see.');
    if (!Number.isInteger(min) || !Number.isInteger(max) || min < MIN_AGE || max > MAX_AGE || min > max) {
      return setError(`Age range must be between ${MIN_AGE} and ${MAX_AGE}, low to high.`);
    }
    setError(null);
    setSaving(true);
    const res = await saveDatingProfile(userId, {
      birth_year: year,
      gender,
      seeking: GENDER_OPTIONS.map((o) => o.value).filter((g) => seeking.has(g)),
      age_min: min,
      age_max: max,
      include_fof: initial?.include_fof ?? true,
    });
    setSaving(false);
    if (!res.ok) return setError(res.msg);
    setStep('opt_in');
    onSaved();
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <Pressable onPress={close} className="flex-1 items-center justify-center bg-black/70 px-6">
        <Pressable
          onPress={(e) => e.stopPropagation()}
          className="w-full max-w-sm rounded-3xl border border-white/10 bg-[#0F1523] p-6">
          <View className="flex-row items-center justify-between">
            <Text className="text-base font-semibold text-[#F2F2F5]">
              {step === 'opt_in' ? 'Discover Date' : 'Your filters'}
            </Text>
            <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
              <X size={18} color="#8E8E98" />
            </Pressable>
          </View>

          {step === 'opt_in' ? (
            <>
              <Text className="mt-3 text-sm leading-relaxed text-[#C7C7CF]">{DISCOVER_DATE_EXPLAINER}</Text>
              <Pressable
                onPress={() => setStep('filters')}
                className="mt-6 rounded-xl bg-[#3B7DD8] px-4 py-3 active:opacity-80">
                <Text className="text-center text-sm font-semibold text-white">Opt in</Text>
              </Pressable>
              <Pressable onPress={close} className="mt-2 py-2 active:opacity-70">
                <Text className="text-center text-sm text-[#8E8E98]">Not now</Text>
              </Pressable>
            </>
          ) : (
            <ScrollView keyboardShouldPersistTaps="handled" className="mt-3" style={{ maxHeight: FILTERS_MAX_HEIGHT }}>
              {!DISCOVER_DATE_LIVE ? (
                <View className="rounded-xl border border-[#3B7DD8]/40 bg-[#3B7DD8]/15 px-3 py-2">
                  <Text className="text-xs leading-relaxed text-[#C7C7CF]">
                    Going live soon. Set your filters now and we&apos;ll let you know when Discover Date opens.
                  </Text>
                </View>
              ) : null}

              <Text className="mt-4 text-xs uppercase tracking-wider text-[#52525C]">Year you were born</Text>
              <TextInput
                value={birthYear}
                onChangeText={(t) => setBirthYear(t.replace(/\D/g, '').slice(0, 4))}
                keyboardType="number-pad"
                placeholder="1995"
                placeholderTextColor="#52525C"
                maxLength={4}
                className={`mt-2 ${INPUT}`}
              />

              <Text className="mt-4 text-xs uppercase tracking-wider text-[#52525C]">I am</Text>
              <ChipRow selected={gender ? new Set([gender]) : new Set()} onToggle={setGender} />

              <Text className="mt-4 text-xs uppercase tracking-wider text-[#52525C]">Show me</Text>
              <ChipRow selected={seeking} onToggle={toggleSeeking} />

              <Text className="mt-4 text-xs uppercase tracking-wider text-[#52525C]">Age range</Text>
              <View className="mt-2 flex-row items-center gap-3">
                <TextInput
                  value={ageMin}
                  onChangeText={(t) => setAgeMin(t.replace(/\D/g, '').slice(0, 2))}
                  keyboardType="number-pad"
                  maxLength={2}
                  accessibilityLabel="Minimum age"
                  className={`flex-1 text-center ${INPUT}`}
                />
                <Text className="text-sm text-[#8E8E98]">to</Text>
                <TextInput
                  value={ageMax}
                  onChangeText={(t) => setAgeMax(t.replace(/\D/g, '').slice(0, 2))}
                  keyboardType="number-pad"
                  maxLength={2}
                  accessibilityLabel="Maximum age"
                  className={`flex-1 text-center ${INPUT}`}
                />
              </View>

              {error ? <Text className="mt-3 text-xs text-red-400">{error}</Text> : null}

              <Pressable
                onPress={finish}
                disabled={saving}
                className="mt-6 rounded-xl bg-[#3B7DD8] px-4 py-3 active:opacity-80">
                {saving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text className="text-center text-sm font-semibold text-white">Finish</Text>
                )}
              </Pressable>
            </ScrollView>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function ChipRow({ selected, onToggle }: { selected: Set<Gender>; onToggle: (g: Gender) => void }) {
  return (
    <View className="mt-2 flex-row flex-wrap gap-2">
      {GENDER_OPTIONS.map((o) => {
        const on = selected.has(o.value);
        return (
          <Pressable
            key={o.value}
            onPress={() => onToggle(o.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            className={`rounded-full border px-3 py-1.5 active:opacity-70 ${
              on ? 'border-[#3B7DD8] bg-[#3B7DD8]/20' : 'border-white/10 bg-white/5'
            }`}>
            <Text className={`text-sm ${on ? 'text-[#F2F2F5]' : 'text-[#8E8E98]'}`}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
