// First-enable flow for Discover Date, three screens in one modal:
//   opt_in  → explainer + "not live yet" blurb, Opt in / Not now
//   me      → year born, gender                        (step 1 of 2)
//   prefs   → genders to match, age range              (step 2 of 2)
// Finishing saves the profile (enabled) and the parent flips its toggle
// on; closing at any point saves nothing and leaves the toggle off.
// Design: 2026-10-01 mock, option B (two short steps, no scrolling).
//
// Inputs are plain numeric fields (no picker dependency). 18+ is enforced
// here and by a DB check.

import { X } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, Text, TextInput, View } from 'react-native';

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
  // Re-running the sheet starts from these values.
  initial?: DatingProfile | null;
};

type Step = 'opt_in' | 'me' | 'prefs';

const INPUT = 'rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-[16px] text-[#F2F2F5]';
const PRIMARY = 'rounded-xl bg-[#3B7DD8] px-4 py-3.5 active:opacity-80';
const PRIMARY_TEXT = 'text-center text-[15px] font-semibold text-white';

export default function DatingOptInSheet({ visible, onClose, onSaved, userId, initial }: Props) {
  const [step, setStep] = useState<Step>('opt_in');
  const [birthYear, setBirthYear] = useState(initial ? String(initial.birth_year) : '');
  const [gender, setGender] = useState<Gender | null>(initial?.gender ?? null);
  const [seeking, setSeeking] = useState<Set<Gender>>(() => new Set(initial?.seeking ?? []));
  const [ageMin, setAgeMin] = useState(String(initial?.age_min ?? 25));
  const [ageMax, setAgeMax] = useState(String(initial?.age_max ?? 40));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function go(next: Step) {
    setError(null);
    setStep(next);
  }

  function close() {
    go('opt_in');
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

  function nextFromMe() {
    const maxYear = new Date().getFullYear() - MIN_AGE;
    const year = Number(birthYear);
    if (!/^\d{4}$/.test(birthYear) || year < 1900 || year > maxYear) {
      return setError(`Enter the year you were born. You need to be ${MIN_AGE} or older.`);
    }
    if (!gender) return setError('Pick your gender.');
    go('prefs');
  }

  async function finish() {
    const min = Number(ageMin);
    const max = Number(ageMax);
    if (seeking.size === 0) return setError('Pick at least one gender.');
    if (!Number.isInteger(min) || !Number.isInteger(max) || min < MIN_AGE || max > MAX_AGE || min > max) {
      return setError(`Ages must be between ${MIN_AGE} and ${MAX_AGE}, low to high.`);
    }
    setError(null);
    setSaving(true);
    const res = await saveDatingProfile(userId, {
      birth_year: Number(birthYear),
      gender: gender as Gender,
      seeking: GENDER_OPTIONS.map((o) => o.value).filter((g) => seeking.has(g)),
      age_min: min,
      age_max: max,
      include_fof: initial?.include_fof ?? true,
    });
    setSaving(false);
    if (!res.ok) return setError(res.msg);
    go('opt_in');
    onSaved();
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <Pressable onPress={close} className="flex-1 items-center justify-center bg-black/70 px-4">
        <Pressable
          onPress={(e) => e.stopPropagation()}
          className="w-full max-w-sm rounded-3xl border border-white/10 bg-[#0F1523] p-5">
          <Header step={step} onClose={close} />

          {step === 'opt_in' ? (
            <>
              <Text className="mt-3 text-sm leading-relaxed text-[#C7C7CF]">{DISCOVER_DATE_EXPLAINER}</Text>
              {!DISCOVER_DATE_LIVE ? (
                <View className="mt-4 rounded-xl border border-[#3B7DD8]/40 bg-[#3B7DD8]/15 px-3 py-2.5">
                  <Text className="text-xs leading-relaxed text-[#C7C7CF]">
                    Not live yet. Opt in and set your preferences now, and we&apos;ll let you know when
                    Discover Date opens.
                  </Text>
                </View>
              ) : null}
              <Pressable onPress={() => go('me')} className={`mt-6 ${PRIMARY}`}>
                <Text className={PRIMARY_TEXT}>Opt in</Text>
              </Pressable>
              <Pressable onPress={close} className="mt-2 py-2 active:opacity-70">
                <Text className="text-center text-sm text-[#8E8E98]">Not now</Text>
              </Pressable>
            </>
          ) : null}

          {step === 'me' ? (
            <>
              <Text className="mt-5 text-[13px] text-[#8E8E98]">Year I was born</Text>
              <TextInput
                value={birthYear}
                onChangeText={(t) => setBirthYear(t.replace(/\D/g, '').slice(0, 4))}
                keyboardType="number-pad"
                placeholder="1995"
                placeholderTextColor="#52525C"
                maxLength={4}
                accessibilityLabel="Year I was born"
                className={`mt-2 w-32 ${INPUT}`}
              />
              <Text className="mt-4 text-[13px] text-[#8E8E98]">Gender</Text>
              <ChipRow
                labels="label"
                selected={gender ? new Set([gender]) : new Set()}
                onToggle={setGender}
              />
              <FieldError msg={error} />
              <Pressable onPress={nextFromMe} className={`mt-7 ${PRIMARY}`}>
                <Text className={PRIMARY_TEXT}>Next</Text>
              </Pressable>
            </>
          ) : null}

          {step === 'prefs' ? (
            <>
              <Text className="mt-5 text-[13px] text-[#8E8E98]">Genders</Text>
              <ChipRow labels="plural" selected={seeking} onToggle={toggleSeeking} />
              <Text className="mt-4 text-[13px] text-[#8E8E98]">Ages</Text>
              <View className="mt-2 flex-row items-center gap-2.5">
                <TextInput
                  value={ageMin}
                  onChangeText={(t) => setAgeMin(t.replace(/\D/g, '').slice(0, 2))}
                  keyboardType="number-pad"
                  maxLength={2}
                  accessibilityLabel="Minimum age"
                  className={`w-[72px] text-center ${INPUT}`}
                />
                <Text className="text-sm text-[#8E8E98]">to</Text>
                <TextInput
                  value={ageMax}
                  onChangeText={(t) => setAgeMax(t.replace(/\D/g, '').slice(0, 2))}
                  keyboardType="number-pad"
                  maxLength={2}
                  accessibilityLabel="Maximum age"
                  className={`w-[72px] text-center ${INPUT}`}
                />
              </View>
              <FieldError msg={error} />
              <View className="mt-7 flex-row gap-2.5">
                <Pressable
                  onPress={() => go('me')}
                  disabled={saving}
                  className="w-24 rounded-xl border border-white/10 bg-white/5 px-4 py-3.5 active:opacity-70">
                  <Text className="text-center text-[15px] font-semibold text-[#F2F2F5]">Back</Text>
                </Pressable>
                <Pressable onPress={finish} disabled={saving} className={`flex-1 ${PRIMARY}`}>
                  {saving ? <ActivityIndicator color="#fff" /> : <Text className={PRIMARY_TEXT}>Finish</Text>}
                </Pressable>
              </View>
            </>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// Title row + close. Steps 1 and 2 add a "Step n of 2" eyebrow and a
// two-segment progress bar.
function Header({ step, onClose }: { step: Step; onClose: () => void }) {
  const stepIndex = step === 'me' ? 1 : step === 'prefs' ? 2 : 0;
  const title = step === 'me' ? 'Me' : step === 'prefs' ? 'Dating Preferences' : 'Discover Date';
  return (
    <View>
      <View className="flex-row items-center justify-between">
        <View>
          {stepIndex > 0 ? (
            <Text className="text-[11px] font-semibold uppercase tracking-wider text-[#52525C]">
              Step {stepIndex} of 2
            </Text>
          ) : null}
          <Text className="text-[17px] font-semibold text-[#F2F2F5]">{title}</Text>
        </View>
        <Pressable
          onPress={onClose}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Close"
          className="h-8 w-8 items-center justify-center rounded-full bg-white/10 active:opacity-70">
          <X size={16} color="#8E8E98" />
        </Pressable>
      </View>
      {stepIndex > 0 ? (
        <View className="mt-3.5 flex-row gap-1.5">
          <View className="h-[3px] flex-1 rounded-full bg-[#3B7DD8]" />
          <View className={`h-[3px] flex-1 rounded-full ${stepIndex === 2 ? 'bg-[#3B7DD8]' : 'bg-white/10'}`} />
        </View>
      ) : null}
    </View>
  );
}

function FieldError({ msg }: { msg: string | null }) {
  if (!msg) return null;
  return <Text className="mt-3 text-xs text-red-400">{msg}</Text>;
}

function ChipRow({
  labels,
  selected,
  onToggle,
}: {
  labels: 'label' | 'plural';
  selected: Set<Gender>;
  onToggle: (g: Gender) => void;
}) {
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
            className={`rounded-full border px-3.5 py-2 active:opacity-70 ${
              on ? 'border-[#3B7DD8] bg-[#3B7DD8]/20' : 'border-white/10 bg-white/5'
            }`}>
            <Text className={`text-sm ${on ? 'text-[#F2F2F5]' : 'text-[#8E8E98]'}`}>{o[labels]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
