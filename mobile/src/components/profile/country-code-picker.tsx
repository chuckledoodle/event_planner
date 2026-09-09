// Dial-code picker for the phone field: a "+1" pill that opens a searchable
// country list. US is first and preselected; everything the number library
// knows is available.

import type { CountryCode } from 'libphonenumber-js';
import { X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, Text, TextInput, View } from 'react-native';

import { countryOptions, dialCodeOf, type CountryOption } from '@/lib/phone';

type Props = {
  value: CountryCode;
  onChange: (code: CountryCode) => void;
};

export default function CountryCodePicker({ value, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const options = useMemo(() => {
    const all = countryOptions();
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter((o) => o.name.toLowerCase().includes(q) || o.dial.includes(q) || o.code.toLowerCase() === q);
  }, [query]);

  function pick(o: CountryOption) {
    onChange(o.code);
    setOpen(false);
    setQuery('');
  }

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityLabel="Change country code"
        className="items-center justify-center rounded-xl border border-white/10 bg-white/5 px-3 active:opacity-70">
        <Text className="text-[16px] text-[#F2F2F5]">{dialCodeOf(value)}</Text>
      </Pressable>

      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <View className="flex-1 bg-[#080D16] px-5 pt-14">
          <View className="flex-row items-center justify-between">
            <Text className="text-base font-semibold text-[#F2F2F5]">Country code</Text>
            <Pressable onPress={() => setOpen(false)} hitSlop={10}>
              <X size={20} color="#8E8E98" />
            </Pressable>
          </View>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search country or code"
            placeholderTextColor="#52525C"
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus
            className="mt-4 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-[16px] text-[#F2F2F5]"
          />
          <FlatList
            data={options}
            keyExtractor={(o) => o.code}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingVertical: 12, paddingBottom: 40 }}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => pick(item)}
                className={`flex-row items-center justify-between rounded-xl px-3 py-3 active:opacity-70 ${item.code === value ? 'bg-[#3B7DD8]/15' : ''}`}>
                <Text className="flex-1 text-sm text-[#F2F2F5]" numberOfLines={1}>{item.name}</Text>
                <Text className="pl-3 text-sm text-[#8E8E98]">{item.dial}</Text>
              </Pressable>
            )}
          />
        </View>
      </Modal>
    </>
  );
}
