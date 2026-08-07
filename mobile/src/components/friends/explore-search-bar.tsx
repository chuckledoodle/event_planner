// Explore-mode search: magnifying-glass icon that expands to a text input
// when tapped. Debounces onChange so we don't fire a query on every keystroke.
// Clearing the input collapses back to the icon.

import { Search, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, TextInput, View } from 'react-native';

type Props = {
  onChange: (query: string) => void;
  debounceMs?: number;
};

const DEFAULT_DEBOUNCE_MS = 250;

export default function ExploreSearchBar({ onChange, debounceMs = DEFAULT_DEBOUNCE_MS }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [text, setText] = useState('');
  const inputRef = useRef<TextInput>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
  }, []);

  const push = (next: string) => {
    setText(next);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => onChange(next.trim()), debounceMs);
  };

  const submit = () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    onChange(text.trim());
    Keyboard.dismiss();
  };

  const collapse = () => {
    setExpanded(false);
    setText('');
    if (debounceRef.current) clearTimeout(debounceRef.current);
    onChange('');
  };

  if (!expanded) {
    return (
      <Pressable
        onPress={() => {
          setExpanded(true);
          // Focus after the input mounts on the next frame.
          setTimeout(() => inputRef.current?.focus(), 0);
        }}
        hitSlop={8}
        className="rounded-full border border-white/10 bg-[#0F1523]/85 p-2">
        <Search size={14} color="#8E8E98" strokeWidth={2.25} />
      </Pressable>
    );
  }

  return (
    <View className="flex-row items-center rounded-full border border-white/10 bg-[#0F1523]/85 pl-2.5 pr-1">
      <Search size={13} color="#8E8E98" strokeWidth={2.25} />
      <TextInput
        ref={inputRef}
        value={text}
        onChangeText={push}
        onSubmitEditing={submit}
        placeholder="Search events"
        placeholderTextColor="#52525C"
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        blurOnSubmit
        style={{
          minWidth: 140,
          maxWidth: 200,
          paddingVertical: 4,
          paddingHorizontal: 6,
          fontSize: 12,
          color: '#F2F2F5',
        }}
      />
      <Pressable onPress={collapse} hitSlop={8} className="rounded-full p-1">
        <X size={13} color="#8E8E98" strokeWidth={2.25} />
      </Pressable>
    </View>
  );
}
