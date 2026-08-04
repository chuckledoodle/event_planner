import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';

import FriendRow from './friend-row';

import { supabase } from '@/lib/supabase';

type FoundUser = {
  id: string;
  name: string;
  email: string;
  profile_photo_url: string | null;
};

type Result =
  | { kind: 'idle' }
  | { kind: 'error'; msg: string }
  | { kind: 'notFound' }
  | { kind: 'found'; user: FoundUser; status: 'none' | 'pending' | 'accepted' | 'sent' };

type Props = {
  myUserId: string;
  myEmail: string;
  onRequestSent: () => void;
};

export default function EmailSearch({ myUserId, myEmail, onRequestSent }: Props) {
  const [email, setEmail] = useState('');
  const [result, setResult] = useState<Result>({ kind: 'idle' });
  const [busy, setBusy] = useState(false);

  async function search() {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed) return setResult({ kind: 'error', msg: 'Email is required' });
    if (trimmed === myEmail.toLowerCase()) return setResult({ kind: 'error', msg: "That's your own email" });

    setBusy(true);
    setResult({ kind: 'idle' });
    const { data: found } = await supabase
      .from('users')
      .select('id, name, email, profile_photo_url')
      .eq('email', trimmed)
      .maybeSingle();

    if (!found) {
      setBusy(false);
      return setResult({ kind: 'notFound' });
    }

    const { data: friendship } = await supabase
      .from('friendships')
      .select('id, status')
      .or(`and(requester_id.eq.${myUserId},addressee_id.eq.${found.id}),and(requester_id.eq.${found.id},addressee_id.eq.${myUserId})`)
      .maybeSingle();

    setBusy(false);
    const status =
      friendship?.status === 'accepted' ? 'accepted'
      : friendship?.status === 'pending' ? 'pending'
      : 'none';
    setResult({ kind: 'found', user: found as FoundUser, status });
  }

  async function sendRequest() {
    if (result.kind !== 'found') return;
    setBusy(true);
    const { error } = await supabase
      .from('friendships')
      .insert({ requester_id: myUserId, addressee_id: result.user.id, status: 'pending' });
    setBusy(false);
    if (error) return setResult({ kind: 'error', msg: error.message });
    setResult({ ...result, status: 'sent' });
    onRequestSent();
  }

  return (
    <View className="gap-3">
      <View className="flex-row gap-2">
        <TextInput
          value={email}
          onChangeText={setEmail}
          placeholder="Search by email"
          placeholderTextColor="#52525C"
          autoCapitalize="none"
          keyboardType="email-address"
          autoCorrect={false}
          onSubmitEditing={search}
          returnKeyType="search"
          className="flex-1 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-[#F2F2F5]"
        />
        <Pressable
          onPress={search}
          disabled={busy}
          className="shrink-0 items-center justify-center rounded-xl bg-[#3B7DD8] px-4 py-2.5 active:opacity-80 disabled:opacity-50">
          {busy ? <ActivityIndicator color="#fff" /> : <Text className="text-sm font-semibold text-white">Search</Text>}
        </Pressable>
      </View>

      {result.kind === 'error' && <Text className="text-sm text-red-400">{result.msg}</Text>}
      {result.kind === 'notFound' && <Text className="text-sm text-[#52525C]">No user found with that email.</Text>}

      {result.kind === 'found' && (
        <View className="flex-row items-center justify-between rounded-xl border border-white/10 bg-[#0F1523] px-4 py-3">
          <View className="flex-1">
            <FriendRow
              name={result.user.name}
              email={result.user.email}
              profilePhotoUrl={result.user.profile_photo_url}
            />
          </View>
          <View className="pl-3">
            {result.status === 'accepted' && <Text className="text-xs text-[#52525C]">Already friends</Text>}
            {result.status === 'pending' && <Text className="text-xs text-[#52525C]">Request pending</Text>}
            {result.status === 'sent' && <Text className="text-xs font-medium text-emerald-400">Request sent!</Text>}
            {result.status === 'none' && (
              <Pressable
                onPress={sendRequest}
                disabled={busy}
                className="rounded-lg bg-[#3B7DD8] px-3 py-1.5 active:opacity-80 disabled:opacity-50">
                <Text className="text-xs font-semibold text-white">Add friend</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}
    </View>
  );
}
