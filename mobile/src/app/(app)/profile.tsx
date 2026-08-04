import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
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

const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'] as const;

export default function ProfileScreen() {
  const { session, profile, refreshProfile } = useSession();
  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [isBridge, setIsBridge] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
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

  async function handlePickAvatar() {
    setStatus(null);
    if (!session) return;

    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return setStatus({ kind: 'error', msg: 'Photo library access denied' });

    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (picked.canceled || !picked.assets[0]) return;
    const asset = picked.assets[0];

    const contentType = asset.mimeType && ALLOWED_MIME.includes(asset.mimeType as typeof ALLOWED_MIME[number])
      ? asset.mimeType
      : 'image/jpeg';

    setUploadingAvatar(true);
    try {
      const arrayBuffer = await fetch(asset.uri).then(r => r.arrayBuffer());
      const path = `${session.user.id}/avatar`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(path, arrayBuffer, { contentType, upsert: true });
      if (uploadError) throw uploadError;

      // Cache-bust so the new image shows immediately (Supabase's public URL
      // is CDN-cached by path; the ?t= query forces a new fetch).
      const { data } = supabase.storage.from('avatars').getPublicUrl(path);
      const cacheBusted = `${data.publicUrl}?t=${Date.now()}`;

      const { error: updateError } = await supabase
        .from('users')
        .update({ profile_photo_url: cacheBusted })
        .eq('id', session.user.id);
      if (updateError) throw updateError;

      await refreshProfile();
      setStatus({ kind: 'success', msg: 'Avatar updated' });
    } catch (e: unknown) {
      const err = e as { message?: string };
      setStatus({ kind: 'error', msg: err.message ?? 'Upload failed' });
    }
    setUploadingAvatar(false);
  }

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

          <View className="mt-6 items-center">
            <Pressable onPress={handlePickAvatar} disabled={uploadingAvatar}>
              <View className="h-24 w-24 items-center justify-center overflow-hidden rounded-full border border-white/10 bg-[#0F1523]">
                {profile?.profile_photo_url ? (
                  <Image
                    source={{ uri: profile.profile_photo_url }}
                    style={{ width: 96, height: 96 }}
                    contentFit="cover"
                  />
                ) : (
                  <Text className="text-3xl text-[#F2F2F5]">
                    {(profile?.name?.[0] ?? email[0] ?? '?').toUpperCase()}
                  </Text>
                )}
                {uploadingAvatar ? (
                  <View className="absolute inset-0 items-center justify-center bg-black/50">
                    <ActivityIndicator color="#fff" />
                  </View>
                ) : null}
              </View>
            </Pressable>
            <Text className="mt-2 text-xs text-[#52525C]">Tap to change</Text>
          </View>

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
