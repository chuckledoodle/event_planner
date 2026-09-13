// Phone number entry + SMS verification, rendered by Settings (onboarding dropped it 2026-09-13).
// Owns the small state machine (enter number -> enter code -> verified) and
// delegates each step to lib/phone-verification.
//
// Only a verified number is matchable: public.user_phones is written solely
// by a DB trigger fed from auth.users, and RLS blocks client writes. So the
// UI has no way to shortcut verification even if it wanted to.

import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, TextInput, View } from 'react-native';

import PhoneOtpInput from './phone-otp-input';

import { clearDeferredLink, peekDeferredLink } from '@/lib/deferred-link';
import { redeemPhoneInvite } from '@/lib/friend-discovery';
import { DEFAULT_COUNTRY, formatForDisplay, toE164 } from '@/lib/phone';
import type { CountryCode } from 'libphonenumber-js';

import CountryCodePicker from './country-code-picker';
import {
  getVerifiedPhone,
  removePhone,
  sendPhoneCode,
  verifyPhoneCode,
} from '@/lib/phone-verification';

type Props = {
  userId: string;
  /** Rendered under the input. Callers set the framing for their context. */
  helpText: string;
  onVerified?: (e164: string | null) => void;
};

type Step =
  | { kind: 'loading' }
  | { kind: 'entry' }
  | { kind: 'code'; e164: string }
  | { kind: 'verified'; e164: string };

export default function PhoneNumberField({ userId, helpText, onVerified }: Props) {
  const [step, setStep] = useState<Step>({ kind: 'loading' });
  const [draft, setDraft] = useState('');
  const [country, setCountry] = useState<CountryCode>(DEFAULT_COUNTRY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Name of the inviter we just auto-connected with, for a one-line confirmation.
  const [connected, setConnected] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getVerifiedPhone(userId).then((e164) => {
      if (cancelled) return;
      setStep(e164 ? { kind: 'verified', e164 } : { kind: 'entry' });
    });
    return () => { cancelled = true; };
  }, [userId]);

  const handleSendCode = useCallback(async (e164: string) => {
    setError(null);
    setBusy(true);
    const result = await sendPhoneCode(e164);
    setBusy(false);
    if (!result.ok) return setError(result.msg);
    setStep({ kind: 'code', e164 });
  }, []);

  async function handleStart() {
    setError(null);
    const e164 = toE164(draft.trim(), country);
    if (!e164) return setError("That doesn't look like a valid phone number");

    // A number-bound invite (link texted to this number) proves ownership
    // without a code. Try it first; anything but a clean match falls
    // through to the normal OTP send.
    const pending = await peekDeferredLink();
    if (pending?.kind === 'invite') {
      setBusy(true);
      const result = await redeemPhoneInvite(pending.token, e164);
      setBusy(false);
      if ('status' in result) {
        if (result.status === 'success') {
          await clearDeferredLink();
          setStep({ kind: 'verified', e164 });
          setConnected(result.inviter?.name ?? null);
          onVerified?.(e164);
          return;
        }
        if (result.status === 'phone_taken') {
          return setError('That number is already verified on another account.');
        }
        if (result.status === 'invalid' || result.status === 'expired' || result.status === 'self') {
          await clearDeferredLink();
        }
        // 'mismatch' / 'invalid_phone': keep the token for a later attempt
        // with the right number; verify this one by code.
      }
    }

    await handleSendCode(e164);
  }

  async function handleVerify(code: string) {
    if (step.kind !== 'code') return;
    setError(null);
    setBusy(true);
    const result = await verifyPhoneCode(step.e164, code);
    setBusy(false);
    if (!result.ok) return setError(result.msg);
    setStep({ kind: 'verified', e164: step.e164 });
    onVerified?.(step.e164);
  }

  async function handleRemove() {
    setError(null);
    setBusy(true);
    const result = await removePhone();
    setBusy(false);
    if (!result.ok) return setError(result.msg);
    setDraft('');
    setStep({ kind: 'entry' });
    onVerified?.(null);
  }

  function confirmRemove() {
    Alert.alert(
      'Remove your number?',
      'Friends who have your number won’t be able to find you from their contacts any more. You can add it back later.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: handleRemove },
      ],
    );
  }

  if (step.kind === 'loading') {
    return (
      <View className="py-3">
        <ActivityIndicator color="#8E8E98" />
      </View>
    );
  }

  if (step.kind === 'code') {
    return (
      <PhoneOtpInput
        e164={step.e164}
        busy={busy}
        error={error}
        onSubmit={handleVerify}
        onResend={() => handleSendCode(step.e164)}
        onChangeNumber={() => { setError(null); setStep({ kind: 'entry' }); }}
      />
    );
  }

  if (step.kind === 'verified') {
    return (
      <View>
        <View className="flex-row items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3">
          <View className="flex-1">
            <Text className="text-base text-[#F2F2F5]">{formatForDisplay(step.e164)}</Text>
            <Text className="mt-0.5 text-xs text-emerald-400">
              {connected ? `Verified · connected with ${connected}` : 'Verified'}
            </Text>
          </View>
          <Pressable
            onPress={confirmRemove}
            disabled={busy}
            className="shrink-0 rounded-lg border border-white/10 px-3 py-1.5 active:opacity-70 disabled:opacity-50">
            {busy
              ? <ActivityIndicator color="#fff" size="small" />
              : <Text className="text-xs text-[#F2F2F5]">Remove</Text>}
          </Pressable>
        </View>
        {error ? <Text className="mt-2 text-sm text-red-400">{error}</Text> : null}
      </View>
    );
  }

  return (
    <View>
      <View className="flex-row gap-2">
        {/* +1 preselected; tap to pick another country. The number is
            parsed for the chosen country, so users type the national part. */}
        <CountryCodePicker value={country} onChange={setCountry} />
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="(212) 555-0123"
          placeholderTextColor="#52525C"
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          maxLength={24}
          onSubmitEditing={handleStart}
          // Digits get generous default tracking on iOS; tighten so the
          // placeholder fits between the +1 box and the button on small
          // screens. text-[16px] (not text-base) avoids descender clipping.
          style={{ letterSpacing: -0.4 }}
          className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/5 px-3 py-3 text-[16px] text-[#F2F2F5]"
        />
        <Pressable
          onPress={handleStart}
          disabled={!draft.trim() || busy}
          className="shrink-0 items-center justify-center rounded-xl bg-[#3B7DD8] px-3 py-3 active:opacity-80 disabled:opacity-40">
          {busy
            ? <ActivityIndicator color="#fff" />
            : <Text className="text-sm font-semibold text-white">Send code</Text>}
        </Pressable>
      </View>

      <Text className="mt-2 text-xs leading-relaxed text-[#8E8E98]">{helpText}</Text>

      {error ? <Text className="mt-2 text-sm text-red-400">{error}</Text> : null}
    </View>
  );
}
