// Compact pre-prompt shown before the OS contacts dialog, in the style of
// the "Connect contacts" rows other social apps use: one line of value, one
// line of privacy, one button. The OS prompt (see contactsPermission in
// app.json) carries the fuller explanation. A denial is close to permanent
// -- the only way back is the Settings app -- so the blocked state points
// there instead of showing a button that would do nothing.

import { Linking, Pressable, Text, View } from 'react-native';

type Props = {
  /** True once the OS prompt has been denied; changes the CTA to Settings. */
  blocked: boolean;
  onContinue: () => void;
};

export default function ContactsPermissionGate({ blocked, onContinue }: Props) {
  return (
    <View className="rounded-2xl border border-white/10 bg-[#0F1523] p-5">
      <Text className="text-sm font-semibold text-[#F2F2F5]">See who you know on Our Atlas</Text>
      <Text className="mt-1 text-xs text-[#8E8E98]">
        {blocked
          ? 'Contacts access is off for Our Atlas. Turn it on in Settings.'
          : 'Only scrambled fingerprints leave your phone, never names or numbers.'}
      </Text>
      <Pressable
        onPress={blocked ? () => Linking.openSettings() : onContinue}
        className="mt-4 items-center rounded-xl bg-[#3B7DD8] px-4 py-3 active:opacity-80">
        <Text className="text-sm font-semibold text-white">
          {blocked ? 'Open Settings' : 'Sync contacts'}
        </Text>
      </Pressable>
    </View>
  );
}
