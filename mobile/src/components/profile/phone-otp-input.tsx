// Second step of phone verification: enter the 6-digit code GoTrue texted.
// Kept separate from PhoneNumberField so each piece stays small and the
// field component only has to own the state machine.

import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';

import { formatForDisplay } from '@/lib/phone';

const CODE_LENGTH = 6;

type Props = {
  /** The number being verified, for the "sent to …" line. */
  e164: string;
  busy: boolean;
  error: string | null;
  onSubmit: (code: string) => void;
  onResend: () => void;
  onChangeNumber: () => void;
};

export default function PhoneOtpInput({
  e164,
  busy,
  error,
  onSubmit,
  onResend,
  onChangeNumber,
}: Props) {
  const [code, setCode] = useState('');
  const ready = code.length === CODE_LENGTH;

  return (
    <View>
      <Text className="text-sm text-[#8E8E98]">
        Enter the code we texted to {formatForDisplay(e164)}.
      </Text>

      <View className="mt-3 flex-row gap-2">
        <TextInput
          value={code}
          onChangeText={(next) => setCode(next.replace(/\D/g, '').slice(0, CODE_LENGTH))}
          placeholder="123456"
          placeholderTextColor="#52525C"
          keyboardType="number-pad"
          autoComplete="sms-otp"
          textContentType="oneTimeCode"
          autoFocus
          maxLength={CODE_LENGTH}
          onSubmitEditing={() => ready && onSubmit(code)}
          // text-[16px] not text-base: a lineHeight on an iOS TextInput clips glyph tails.
          className="flex-1 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-[16px] tracking-[6px] text-[#F2F2F5]"
        />
        <Pressable
          onPress={() => onSubmit(code)}
          disabled={!ready || busy}
          className="shrink-0 items-center justify-center rounded-xl bg-[#3B7DD8] px-4 py-3 active:opacity-80 disabled:opacity-40">
          {busy
            ? <ActivityIndicator color="#fff" />
            : <Text className="text-sm font-semibold text-white">Verify</Text>}
        </Pressable>
      </View>

      {error ? <Text className="mt-2 text-sm text-red-400">{error}</Text> : null}

      <View className="mt-3 flex-row gap-4">
        <Pressable onPress={onResend} disabled={busy} className="active:opacity-70">
          <Text className="text-xs text-[#3B7DD8]">Resend code</Text>
        </Pressable>
        <Pressable onPress={onChangeNumber} disabled={busy} className="active:opacity-70">
          <Text className="text-xs text-[#52525C]">Use a different number</Text>
        </Pressable>
      </View>
    </View>
  );
}
