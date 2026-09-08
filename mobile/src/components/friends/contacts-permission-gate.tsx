// Soft explainer shown before the OS contacts prompt. Apple rejects apps
// that fire a permission dialog with no context, and a cold prompt gets
// denied far more often -- a denial is close to permanent, since the only
// way back is the Settings app.

import { Linking, Pressable, Text, View } from 'react-native';

type Props = {
  /** True once the OS prompt has been denied; changes the CTA to Settings. */
  blocked: boolean;
  onContinue: () => void;
};

const POINTS = [
  'Your contacts are matched on this device — we never upload names, numbers, or email addresses.',
  'Only a scrambled fingerprint of each phone number and email is sent, and it’s never stored.',
  'People who aren’t on Our Atlas stay invisible to us.',
];

export default function ContactsPermissionGate({ blocked, onContinue }: Props) {
  return (
    <View className="rounded-2xl border border-white/10 bg-[#0F1523] p-5">
      <Text className="text-base font-semibold text-[#F2F2F5]">Find friends from contacts</Text>
      <Text className="mt-2 text-sm leading-relaxed text-[#8E8E98]">
        See which of the people already in your phone are on Our Atlas.
      </Text>

      <View className="mt-4 gap-2">
        {POINTS.map((point) => (
          <View key={point} className="flex-row gap-2">
            <Text className="text-sm text-[#3B7DD8]">•</Text>
            <Text className="flex-1 text-xs leading-relaxed text-[#8E8E98]">{point}</Text>
          </View>
        ))}
      </View>

      {blocked ? (
        <>
          <Text className="mt-4 text-sm text-red-400">
            Contacts access is turned off for Our Atlas.
          </Text>
          <Pressable
            onPress={() => Linking.openSettings()}
            className="mt-3 items-center rounded-xl bg-[#3B7DD8] px-4 py-3 active:opacity-80">
            <Text className="text-sm font-semibold text-white">Open Settings</Text>
          </Pressable>
        </>
      ) : (
        <Pressable
          onPress={onContinue}
          className="mt-5 items-center rounded-xl bg-[#3B7DD8] px-4 py-3 active:opacity-80">
          <Text className="text-sm font-semibold text-white">Continue</Text>
        </Pressable>
      )}
    </View>
  );
}
