import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { isProfileComplete, useSession } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

// Editable fields: name, bio, is_bridge (FoF discoverability). Sign out.
// Avatar upload + account deletion (Apple 5.1.1(v) requirement) land in
// a follow-up chunk — each needs additional plumbing (image picker / Edge
// Function).
export default function ProfileScreen() {
  const { session, profile, refreshProfile } = useSession();
  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [isBridge, setIsBridge] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ kind: 'success' | 'error'; msg: string } | null>(null);

  useEffect(() => {
    if (!profile) return;
    setName(profile.name);
    setBio(profile.bio ?? '');
    setIsBridge(profile.is_bridge);
  }, [profile]);

  const email = session?.user.email ?? '';
  const dirty =
    profile !== null &&
    (name !== profile.name || bio !== (profile.bio ?? '') || isBridge !== profile.is_bridge);

  function confirmDelete() {
    Alert.alert(
      'Delete account?',
      'This permanently deletes your Atlas account, RSVPs, friendships, and any events you created. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: handleDelete },
      ]
    );
  }

  async function handleDelete() {
    setStatus(null);
    const { error } = await supabase.functions.invoke('delete-my-account', { method: 'POST' });
    if (error) return setStatus({ kind: 'error', msg: error.message });
    // Clear local session; AuthGate then bounces to login.
    await supabase.auth.signOut();
  }

  async function handleSave() {
    setStatus(null);
    const trimmedName = name.trim();
    const trimmedBio = bio.trim();
    if (!trimmedName) return setStatus({ kind: 'error', msg: 'Name is required' });
    if (trimmedName.length > 100) return setStatus({ kind: 'error', msg: 'Name too long' });
    if (trimmedBio.length > 500) return setStatus({ kind: 'error', msg: 'Bio too long' });
    if (!isProfileComplete(trimmedName, email)) {
      return setStatus({ kind: 'error', msg: `Pick something other than "${email.split('@')[0]}"` });
    }
    if (!session) return setStatus({ kind: 'error', msg: 'Not authenticated' });
    setSaving(true);
    const { error } = await supabase
      .from('users')
      .update({ name: trimmedName, bio: trimmedBio || null, is_bridge: isBridge })
      .eq('id', session.user.id);
    setSaving(false);
    if (error) return setStatus({ kind: 'error', msg: error.message });
    await refreshProfile();
    setStatus({ kind: 'success', msg: 'Saved' });
  }

  return (
    <SafeAreaView className="flex-1 bg-[#080D16]">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <ScrollView contentContainerClassName="px-6 pt-6 pb-12">
          <Text className="text-xl font-bold text-[#F2F2F5]">Profile</Text>

          <View className="mt-6 rounded-2xl border border-white/10 bg-[#0F1523] p-5">
            <Text className="text-xs uppercase tracking-wider text-[#52525C]">Email</Text>
            <Text className="mt-1 text-base text-[#F2F2F5]">{email}</Text>
          </View>

          <View className="mt-4 rounded-2xl border border-white/10 bg-[#0F1523] p-5">
            <Text className="text-xs uppercase tracking-wider text-[#52525C]">Name</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Your name"
              placeholderTextColor="#52525C"
              autoCapitalize="words"
              maxLength={100}
              className="mt-2 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-base text-[#F2F2F5]"
            />

            <Text className="mt-5 text-xs uppercase tracking-wider text-[#52525C]">Bio</Text>
            <TextInput
              value={bio}
              onChangeText={setBio}
              placeholder="A few words about you"
              placeholderTextColor="#52525C"
              multiline
              numberOfLines={3}
              maxLength={500}
              className="mt-2 min-h-[80px] rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-base text-[#F2F2F5]"
            />

            <View className="mt-5 flex-row items-center justify-between">
              <View className="flex-1 pr-3">
                <Text className="text-xs uppercase tracking-wider text-[#52525C]">
                  Show me to friends-of-friends
                </Text>
                <Text className="mt-1 text-xs text-[#8E8E98]">
                  When on, friends of your friends can see you and your events.
                </Text>
              </View>
              <Switch value={isBridge} onValueChange={setIsBridge} />
            </View>
          </View>

          {status ? (
            <Text
              className={`mt-4 text-sm ${status.kind === 'error' ? 'text-red-400' : 'text-emerald-400'}`}
            >
              {status.msg}
            </Text>
          ) : null}

          <Pressable
            onPress={handleSave}
            disabled={!dirty || saving}
            className="mt-6 flex-row items-center justify-center rounded-xl bg-[#3B7DD8] px-4 py-3 active:opacity-80 disabled:opacity-40"
          >
            {saving
              ? <ActivityIndicator color="#fff" />
              : <Text className="text-base font-semibold text-white">Save</Text>}
          </Pressable>

          <View className="mt-10 border-t border-white/10 pt-6">
            <Pressable
              onPress={() => supabase.auth.signOut()}
              className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 active:opacity-70"
            >
              <Text className="text-center text-sm text-[#F2F2F5]">Sign out</Text>
            </Pressable>

            <Pressable
              onPress={confirmDelete}
              className="mt-3 rounded-xl border border-red-900/50 bg-red-950/30 px-4 py-3 active:opacity-70"
            >
              <Text className="text-center text-sm text-red-400">Delete account</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
