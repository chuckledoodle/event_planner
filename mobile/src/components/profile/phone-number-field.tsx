// Phone number entry, shared by onboarding and Settings. Owns its own
// persistence to public.user_phones (a 1:1 extension table, see the
// migration) so neither caller has to know about that table.
//
// The stored value is always E.164; the raw string the user types is only
// ever a draft. Saving an empty field deletes the row -- that's how a user
// withdraws their number.

import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';

import { formatForDisplay, toE164 } from '@/lib/phone';
import { supabase } from '@/lib/supabase';

type Props = {
  userId: string;
  /** Rendered under the input. Callers set the framing for their context. */
  helpText: string;
  onSaved?: (e164: string | null) => void;
};

export default function PhoneNumberField({ userId, helpText, onSaved }: Props) {
  const [draft, setDraft] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ kind: 'success' | 'error'; msg: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from('user_phones')
        .select('phone_e164')
        .eq('user_id', userId)
        .maybeSingle();
      if (cancelled) return;
      const e164 = (data?.phone_e164 as string | undefined) ?? null;
      setSaved(e164);
      setDraft(e164 ? formatForDisplay(e164) : '');
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [userId]);

  async function handleSave() {
    setStatus(null);
    const trimmed = draft.trim();

    if (!trimmed) {
      if (!saved) return;
      setBusy(true);
      const { error } = await supabase.from('user_phones').delete().eq('user_id', userId);
      setBusy(false);
      if (error) return setStatus({ kind: 'error', msg: error.message });
      setSaved(null);
      setStatus({ kind: 'success', msg: 'Phone number removed' });
      onSaved?.(null);
      return;
    }

    const e164 = toE164(trimmed);
    if (!e164) {
      return setStatus({ kind: 'error', msg: "That doesn't look like a valid phone number" });
    }

    setBusy(true);
    // No .select() chained: phone_sha256 is trigger-derived and the row is
    // read back on next mount anyway.
    const { error } = await supabase
      .from('user_phones')
      .upsert({ user_id: userId, phone_e164: e164 }, { onConflict: 'user_id' });
    setBusy(false);
    if (error) return setStatus({ kind: 'error', msg: error.message });

    setSaved(e164);
    setDraft(formatForDisplay(e164));
    setStatus({ kind: 'success', msg: 'Phone number saved' });
    onSaved?.(e164);
  }

  const dirty = !loading && draft.trim() !== (saved ? formatForDisplay(saved) : '');

  if (loading) {
    return (
      <View className="py-3">
        <ActivityIndicator color="#8E8E98" />
      </View>
    );
  }

  return (
    <View>
      <View className="flex-row gap-2">
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="+1 212 555 0123"
          placeholderTextColor="#52525C"
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          maxLength={24}
          className="flex-1 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-base text-[#F2F2F5]"
        />
        <Pressable
          onPress={handleSave}
          disabled={!dirty || busy}
          className="shrink-0 items-center justify-center rounded-xl bg-[#3B7DD8] px-4 py-3 active:opacity-80 disabled:opacity-40">
          {busy
            ? <ActivityIndicator color="#fff" />
            : <Text className="text-sm font-semibold text-white">Save</Text>}
        </Pressable>
      </View>

      <Text className="mt-2 text-xs leading-relaxed text-[#8E8E98]">{helpText}</Text>

      {status ? (
        <Text className={`mt-2 text-sm ${status.kind === 'error' ? 'text-red-400' : 'text-emerald-400'}`}>
          {status.msg}
        </Text>
      ) : null}
    </View>
  );
}
