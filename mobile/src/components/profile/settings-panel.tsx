// Settings panel of the Profile screen. Avatar upload, name / bio / privacy
// switches, phone, notifications, sign-out, delete account.
//
// Everything autosaves (2026-09-11): text fields commit on blur, switches on
// toggle, the avatar on pick. There is no Save button; a failed write shows
// an error line and, for a switch, snaps it back.

import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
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

import PhoneNumberField from '@/components/profile/phone-number-field';
import { isProfileComplete, useSession, type Profile } from '@/lib/auth';
import { PHONE_VERIFICATION_ENABLED } from '@/lib/features';
import { supabase } from '@/lib/supabase';

const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'] as const;

export default function SettingsPanel() {
  const { session, profile, refreshProfile } = useSession();
  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [isBridge, setIsBridge] = useState(true);
  const [isDiscoverable, setIsDiscoverable] = useState(true);
  // Which toggle's helper text is currently expanded (only one at a time).
  const [openHelp, setOpenHelp] = useState<'bridge' | 'discoverable' | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [status, setStatus] = useState<{ kind: 'success' | 'error'; msg: string } | null>(null);

  const email = session?.user.email ?? '';

  // Sync local fields from the profile, but only the ones the user hasn't
  // edited since the last sync: a save on one field refreshes the profile,
  // and that refresh must not clobber typing in another field.
  const syncedFrom = useRef<Profile | null>(null);
  useEffect(() => {
    if (!profile) return;
    const prev = syncedFrom.current;
    syncedFrom.current = profile;
    if (!prev || name === prev.name) setName(profile.name);
    if (!prev || bio === (prev.bio ?? '')) setBio(profile.bio ?? '');
    if (!prev || isBridge === prev.is_bridge) setIsBridge(profile.is_bridge);
    if (!prev || isDiscoverable === prev.is_discoverable) setIsDiscoverable(profile.is_discoverable);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- local values are read, not tracked
  }, [profile]);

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
      const arrayBuffer = await fetch(asset.uri).then((r) => r.arrayBuffer());
      const path = `${session.user.id}/avatar`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(path, arrayBuffer, { contentType, upsert: true });
      if (uploadError) throw uploadError;

      const { data } = supabase.storage.from('avatars').getPublicUrl(path);
      const cacheBusted = `${data.publicUrl}?t=${Date.now()}`;

      const { error: updateError } = await supabase
        .from('users')
        .update({ profile_photo_url: cacheBusted })
        .eq('id', session.user.id);
      if (updateError) throw updateError;

      await refreshProfile();
      setStatus({ kind: 'success', msg: 'Profile picture updated' });
    } catch (e: unknown) {
      const err = e as { message?: string };
      setStatus({ kind: 'error', msg: err.message ?? 'Upload failed' });
    }
    setUploadingAvatar(false);
  }

  function confirmDelete() {
    Alert.alert(
      'Delete account?',
      'This permanently deletes your Our Atlas account, RSVPs, friendships, and any events you created. This cannot be undone.',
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
    await supabase.auth.signOut();
  }

  type ProfilePatch = Partial<Pick<Profile, 'name' | 'bio' | 'is_bridge' | 'is_discoverable'>>;

  async function saveProfile(patch: ProfilePatch): Promise<boolean> {
    if (!session) {
      setStatus({ kind: 'error', msg: 'Not authenticated' });
      return false;
    }
    setStatus(null);
    const { error } = await supabase.from('users').update(patch).eq('id', session.user.id);
    if (error) {
      setStatus({ kind: 'error', msg: `Couldn't save — ${error.message}` });
      return false;
    }
    await refreshProfile();
    setStatus({ kind: 'success', msg: 'Saved' });
    return true;
  }

  async function commitName() {
    if (!profile) return;
    const trimmedName = name.trim();
    if (trimmedName === profile.name) return;
    if (!trimmedName) {
      setName(profile.name);
      return setStatus({ kind: 'error', msg: 'Name is required' });
    }
    if (trimmedName.length > 100) return setStatus({ kind: 'error', msg: 'Name too long' });
    if (!isProfileComplete(trimmedName, email)) {
      return setStatus({ kind: 'error', msg: `Pick something other than "${email.split('@')[0]}"` });
    }
    await saveProfile({ name: trimmedName });
  }

  async function commitBio() {
    if (!profile) return;
    const trimmedBio = bio.trim();
    if (trimmedBio === (profile.bio ?? '')) return;
    if (trimmedBio.length > 500) return setStatus({ kind: 'error', msg: 'Bio too long' });
    await saveProfile({ bio: trimmedBio || null });
  }

  async function commitSwitch(field: 'is_bridge' | 'is_discoverable', value: boolean) {
    const set = field === 'is_bridge' ? setIsBridge : setIsDiscoverable;
    set(value);
    const ok = await saveProfile({ [field]: value });
    if (!ok) set(!value);
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1"
    >
      <ScrollView contentContainerClassName="px-6 pt-2 pb-12" keyboardShouldPersistTaps="handled">
        <View className="items-center">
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

        {PHONE_VERIFICATION_ENABLED && session ? (
          <View className="mt-6 rounded-2xl border border-white/10 bg-[#0F1523] p-5">
            <Text className="text-xs uppercase tracking-wider text-[#52525C]">Phone</Text>
            <View className="mt-2">
              <PhoneNumberField
                userId={session.user.id}
                helpText="Optional. We'll text you a code to confirm it's yours. Once verified, friends who have your number can find you from their contacts. Never shown on your profile and never shared."
              />
            </View>
          </View>
        ) : null}

        <View className="mt-6 rounded-2xl border border-white/10 bg-[#0F1523] p-5">
          <Text className="text-xs uppercase tracking-wider text-[#52525C]">Name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            onBlur={commitName}
            placeholder="Your name"
            placeholderTextColor="#52525C"
            autoCapitalize="words"
            maxLength={100}
            className="mt-2 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-[16px] text-[#F2F2F5]"
          />

          <Text className="mt-5 text-xs uppercase tracking-wider text-[#52525C]">Bio</Text>
          <TextInput
            value={bio}
            onChangeText={setBio}
            onBlur={commitBio}
            placeholder="A few words about you"
            placeholderTextColor="#52525C"
            multiline
            numberOfLines={3}
            maxLength={500}
            className="mt-2 min-h-[80px] rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-[16px] text-[#F2F2F5]"
          />

          <View className="mt-6 gap-4 border-t border-white/10 pt-5">
            <PrivacyToggle
              label="Be a bridge"
              value={isBridge}
              onValueChange={(v) => commitSwitch('is_bridge', v)}
              helpOpen={openHelp === 'bridge'}
              onToggleHelp={() => setOpenHelp(openHelp === 'bridge' ? null : 'bridge')}
              helpText="When on, your friends who don't know each other can discover each other through you (they'll see 'via your name' in their friend-of-friend list). You always appear as the connection — never hidden. Turn off to stop introducing people in your network to each other."
            />
            <PrivacyToggle
              label="Discoverable to friends-of-friends"
              value={isDiscoverable}
              onValueChange={(v) => commitSwitch('is_discoverable', v)}
              helpOpen={openHelp === 'discoverable'}
              onToggleHelp={() => setOpenHelp(openHelp === 'discoverable' ? null : 'discoverable')}
              helpText="When on, people who share a mutual friend with you can see you and your events in their friend-of-friend list. Turn off to be visible only to your direct friends."
            />
          </View>
        </View>

        {status ? (
          <Text
            className={`mt-4 text-sm ${status.kind === 'error' ? 'text-red-400' : 'text-emerald-400'}`}
          >
            {status.msg}
          </Text>
        ) : null}

        <NotificationPreferencesSection />

        <BlockedUsersSection />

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
  );
}

type NotificationType = 'share' | 'friend_request' | 'rsvp';
const NOTIFICATION_ROWS: { type: NotificationType; label: string }[] = [
  { type: 'share', label: 'Someone shares an event with me' },
  { type: 'friend_request', label: 'New friend request' },
  { type: 'rsvp', label: 'Someone RSVPs to my event' },
];

// Per-type push notification toggles. Absence of a row in
// notification_preferences means enabled (default = on). Save happens
// on toggle — no Save button, optimistic UI.
function NotificationPreferencesSection() {
  const { session } = useSession();
  const [prefs, setPrefs] = useState<Record<NotificationType, boolean> | null>(null);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from('notification_preferences')
        .select('notification_type, enabled')
        .eq('user_id', session.user.id);
      if (cancelled) return;
      const map: Record<NotificationType, boolean> = {
        share: true,
        friend_request: true,
        rsvp: true,
      };
      type Row = { notification_type: NotificationType; enabled: boolean };
      for (const row of (data ?? []) as Row[]) map[row.notification_type] = row.enabled;
      setPrefs(map);
    })();
    return () => { cancelled = true; };
  }, [session]);

  async function toggle(type: NotificationType, next: boolean) {
    if (!session || !prefs) return;
    const prev = prefs[type];
    setPrefs({ ...prefs, [type]: next });
    const { error } = await supabase
      .from('notification_preferences')
      .upsert(
        { user_id: session.user.id, notification_type: type, enabled: next, updated_at: new Date().toISOString() },
        { onConflict: 'user_id,notification_type' },
      );
    if (error) setPrefs({ ...prefs, [type]: prev });
  }

  if (!prefs) return null;

  return (
    <View className="mt-8 rounded-2xl border border-white/10 bg-[#0F1523] p-5">
      <Text className="text-xs uppercase tracking-wider text-[#52525C]">Notifications</Text>
      <View className="mt-3 gap-3">
        {NOTIFICATION_ROWS.map((row) => (
          <View key={row.type} className="flex-row items-center justify-between">
            <Text className="flex-1 pr-3 text-sm text-[#F2F2F5]">{row.label}</Text>
            <Switch value={prefs[row.type]} onValueChange={(v) => toggle(row.type, v)} />
          </View>
        ))}
      </View>
      <Text className="mt-3 text-[11px] leading-relaxed text-[#52525C]">
        Turn off notifications system-wide from iOS Settings → Our Atlas.
      </Text>
    </View>
  );
}

// Renders the list of users I've blocked. Empty state hidden. Unblock is
// a delete on user_blocks (RLS scopes to blocker only).
function BlockedUsersSection() {
  const { session } = useSession();
  const [blocked, setBlocked] = useState<{ id: string; name: string }[] | null>(null);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from('user_blocks')
        .select('blocked_id, users!user_blocks_blocked_id_fkey(id, name)')
        .eq('blocker_id', session.user.id);
      if (cancelled) return;
      type Row = { blocked_id: string; users: { id: string; name: string } | null };
      const rows = ((data ?? []) as unknown as Row[])
        .filter((r) => r.users !== null)
        .map((r) => ({ id: r.users!.id, name: r.users!.name }));
      setBlocked(rows);
    })();
    return () => { cancelled = true; };
  }, [session]);

  async function unblock(userId: string) {
    if (!session) return;
    const { error } = await supabase
      .from('user_blocks')
      .delete()
      .eq('blocker_id', session.user.id)
      .eq('blocked_id', userId);
    if (error) return;
    setBlocked((prev) => (prev ?? []).filter((u) => u.id !== userId));
  }

  if (!blocked || blocked.length === 0) return null;

  return (
    <View className="mt-8 rounded-2xl border border-white/10 bg-[#0F1523] p-5">
      <Text className="text-xs uppercase tracking-wider text-[#52525C]">
        Blocked users ({blocked.length})
      </Text>
      <View className="mt-3 gap-2">
        {blocked.map((u) => (
          <View
            key={u.id}
            className="flex-row items-center justify-between rounded-xl border border-white/8 bg-[#080D16] px-3 py-2.5">
            <Text className="text-sm text-[#F2F2F5]">{u.name}</Text>
            <Pressable
              onPress={() =>
                Alert.alert('Unblock?', `${u.name} will be able to see you and your events again.`, [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Unblock', onPress: () => unblock(u.id) },
                ])
              }
              className="rounded-lg border border-white/10 px-3 py-1.5 active:opacity-70">
              <Text className="text-xs text-[#F2F2F5]">Unblock</Text>
            </Pressable>
          </View>
        ))}
      </View>
    </View>
  );
}

// Row with a labeled switch + an info button that expands helper text.
// Only one expands at a time (parent tracks which one via openHelp).
function PrivacyToggle({
  label,
  value,
  onValueChange,
  helpOpen,
  onToggleHelp,
  helpText,
}: {
  label: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
  helpOpen: boolean;
  onToggleHelp: () => void;
  helpText: string;
}) {
  return (
    <View>
      <View className="flex-row items-center justify-between">
        <View className="flex-1 flex-row items-center gap-2 pr-3">
          <Text className="text-sm font-medium text-[#F2F2F5]">{label}</Text>
          <Pressable
            onPress={onToggleHelp}
            hitSlop={8}
            className="h-4 w-4 items-center justify-center rounded-full border border-white/20">
            <Text style={{ fontSize: 10, fontWeight: '700', color: '#8E8E98', lineHeight: 12 }}>i</Text>
          </Pressable>
        </View>
        <Switch value={value} onValueChange={onValueChange} />
      </View>
      {helpOpen ? (
        <Text className="mt-2 text-xs leading-relaxed text-[#8E8E98]">{helpText}</Text>
      ) : null}
    </View>
  );
}
