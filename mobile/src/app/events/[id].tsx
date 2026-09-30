// /events/<id>[?invite=<token>] -- an event share link (Universal Link +
// web page). Reads through the anon-safe event_invite_preview RPC so it
// renders before install / sign-in.
//
// Signed in (app or web): event card + "View event" (opens the event sheet
// over the map). With a token from someone else: "<name> invited you" and an
// explicit "Add <name> as a friend" button -- never a silent connection --
// which redeems the generic invite (redeem_invite_link).
// Signed out (web, typically no app): the card, the inviter, "<name> and N
// friends are going", and "Open in Our Atlas", which drops
// `ouratlas:event:<id>[:<token>]` on the clipboard for onboarding to pick
// up (see lib/deferred-link), then goes to the App Store.
// Signed out on native: stash + bounce to login; onboarding lands here.

import Head from 'expo-router/head';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';

import { useEventSheet } from '@/components/events/event-sheet-context';
import { useShareSheet } from '@/components/events/share-sheet-context';
import { useFriendSheet } from '@/components/friends/friend-sheet-context';
import { APP_STORE_URL } from '@/lib/app-store';
import { useSession } from '@/lib/auth';
import { clipboardPayload, stashDeferredLink } from '@/lib/deferred-link';
import { eventInvitePreview, type EventInvitePreview } from '@/lib/event-invites';
import { eventVenueLabel } from '@/lib/event-location';
import { supabase } from '@/lib/supabase';

type State =
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'ready'; event: EventInvitePreview };

// Outcome of "Add <name> as a friend". 'self' covers opening your own link.
type Connect = 'idle' | 'busy' | 'friends' | 'already' | 'self' | 'failed';

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/New_York',
  });
}

function goingLine(inviter: NonNullable<EventInvitePreview['inviter']>): string | null {
  if (!inviter.rsvp) return null;
  const verb = inviter.rsvp === 'going' ? 'is going' : 'is interested';
  const n = inviter.friends_going_count ?? 0;
  if (n === 0) return `${inviter.name} ${verb}`;
  // Possessive on purpose: the count is the INVITER's friends, and the
  // reader has no account yet, so "3 friends" would read as theirs.
  return `${inviter.name} and ${n} of ${inviter.name}’s ${n === 1 ? 'friend is' : 'friends are'} going`;
}

export default function EventLinkScreen() {
  const { id, invite } = useLocalSearchParams<{ id: string; invite?: string }>();
  const token = typeof invite === 'string' && invite.length > 0 ? invite : null;
  const router = useRouter();
  const { session, loading } = useSession();
  const { openEvent, closeEvent, bumpRefresh } = useEventSheet();
  const { closeFriend } = useFriendSheet();
  const { closeShare } = useShareSheet();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [connect, setConnect] = useState<Connect>('idle');

  // A link opened from inside the app should land on this page alone, not
  // underneath whatever sheet was up.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    closeEvent();
    closeFriend();
    closeShare();
  }, [closeEvent, closeFriend, closeShare]);

  useEffect(() => {
    let cancelled = false;
    (id ? eventInvitePreview(id, token) : Promise.resolve(null)).then((ev) => {
      if (cancelled) return;
      setState(ev ? { kind: 'ready', event: ev } : { kind: 'missing' });
    });
    return () => { cancelled = true; };
  }, [id, token]);

  // Native + signed out: remember where we were headed and go sign in.
  useEffect(() => {
    if (loading || session || Platform.OS === 'web' || !id) return;
    stashDeferredLink({ kind: 'event', eventId: id, token }).then(() => router.replace('/(auth)/login'));
  }, [loading, session, id, token, router]);

  async function openInApp() {
    if (!id) return;
    try {
      await Clipboard.setStringAsync(clipboardPayload({ kind: 'event', eventId: id, token }));
    } catch {
      // clipboard is best-effort
    }
    Linking.openURL(APP_STORE_URL);
  }

  function viewEvent() {
    if (state.kind !== 'ready') return;
    const ev = state.event;
    router.replace('/');
    openEvent(ev.id, {
      title: ev.title,
      date: ev.date,
      venueName: ev.venue_name,
      externalUrl: ev.external_url,
      source: ev.source,
      admissionType: ev.admission_type,
    });
  }

  async function addFriend() {
    if (!token || connect === 'busy') return;
    setConnect('busy');
    const { data, error } = await supabase.rpc('redeem_invite_link', { invite_token: token });
    const status = (data as { status?: string } | null)?.status;
    if (error || !status) return setConnect('failed');
    if (status === 'success') {
      bumpRefresh();
      return setConnect('friends');
    }
    if (status === 'already_friends') return setConnect('already');
    if (status === 'self') return setConnect('self');
    setConnect('failed');
  }

  const ev = state.kind === 'ready' ? state.event : null;
  const inviter = ev?.inviter ?? null;
  const going = inviter ? goingLine(inviter) : null;
  const where = ev ? eventVenueLabel(ev) : '';

  return (
    <SafeAreaView className="flex-1 bg-[#080D16]">
      {Platform.OS === 'web' ? (
        <Head>
          <meta name="robots" content="noindex" />
          {ev ? <title>{`${ev.title} · Our Atlas`}</title> : null}
        </Head>
      ) : null}
      <View className="flex-1 items-center justify-center px-8">
        {state.kind === 'loading' ? (
          <ActivityIndicator color="#8E8E98" />
        ) : state.kind === 'missing' || !ev ? (
          <>
            <Text className="text-center text-xl font-bold text-[#F2F2F5]">This event isn’t available</Text>
            <Text className="mt-2 text-center text-sm text-[#8E8E98]">It may have been removed, or the link has expired.</Text>
            <Pressable onPress={() => router.replace('/')} className="mt-8 rounded-xl bg-[#3B7DD8] px-6 py-2.5 active:opacity-80">
              <Text className="text-sm font-semibold text-white">Go to Our Atlas</Text>
            </Pressable>
          </>
        ) : (
          <View className="w-full max-w-sm">
            {inviter ? (
              <View className="mb-5 flex-row items-center gap-3">
                <View className="h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-white/10 bg-[#0F1523]">
                  {inviter.profile_photo_url ? (
                    <Image source={{ uri: inviter.profile_photo_url }} style={{ width: 40, height: 40 }} contentFit="cover" />
                  ) : (
                    <Text className="text-base font-semibold text-[#8E8E98]">{inviter.name[0]?.toUpperCase() ?? '?'}</Text>
                  )}
                </View>
                <Text className="flex-1 text-sm text-[#8E8E98]">
                  <Text className="font-semibold text-[#F2F2F5]">{inviter.name}</Text> invited you
                </Text>
              </View>
            ) : null}

            <View className="overflow-hidden rounded-2xl border border-white/10 bg-[#0F1523]">
              {ev.cover_image_url ? (
                <Image source={{ uri: ev.cover_image_url }} style={{ width: '100%', height: 160 }} contentFit="cover" />
              ) : null}
              <View className="p-5">
                <Text className="text-xl font-bold text-[#F2F2F5]">{ev.title}</Text>
                <Text className="mt-2 text-sm text-[#8E8E98]">{formatWhen(ev.date)}</Text>
                <Text className="mt-1 text-sm text-[#8E8E98]">{where}</Text>
                {ev.cancelled ? (
                  <Text className="mt-3 text-sm font-semibold text-red-400">This event was cancelled.</Text>
                ) : going ? (
                  <View className="mt-4 flex-row items-center gap-2">
                    <View style={{ backgroundColor: '#34D399', width: 6, height: 6, borderRadius: 3 }} />
                    <Text className="text-sm font-medium text-[#F2F2F5]">{going}</Text>
                  </View>
                ) : null}
              </View>
            </View>

            {session ? (
              <View className="mt-6 gap-2">
                <Pressable onPress={viewEvent} className="items-center rounded-xl bg-[#3B7DD8] px-6 py-3 active:opacity-80">
                  <Text className="text-sm font-semibold text-white">View event</Text>
                </Pressable>
                {inviter && token ? (
                  connect === 'friends' ? (
                    <Text className="py-2 text-center text-sm font-medium text-emerald-400">You and {inviter.name} are now friends.</Text>
                  ) : connect === 'already' ? (
                    <Text className="py-2 text-center text-sm text-[#8E8E98]">You and {inviter.name} are already friends.</Text>
                  ) : connect === 'self' ? (
                    <Text className="py-2 text-center text-sm text-[#8E8E98]">This is your own invite link.</Text>
                  ) : (
                    <Pressable
                      onPress={addFriend}
                      disabled={connect === 'busy'}
                      className="items-center rounded-xl border border-white/10 bg-white/5 px-6 py-3 active:opacity-70 disabled:opacity-50">
                      {connect === 'busy'
                        ? <ActivityIndicator color="#F2F2F5" />
                        : <Text className="text-sm font-medium text-[#F2F2F5]">{connect === 'failed' ? 'Failed — retry' : `Add ${inviter.name} as a friend`}</Text>}
                    </Pressable>
                  )
                ) : null}
                <Pressable onPress={() => router.replace('/')} className="items-center py-2 active:opacity-70">
                  <Text className="text-xs text-[#52525C]">Back to the map</Text>
                </Pressable>
              </View>
            ) : (
              <View className="mt-6 gap-2">
                <Pressable onPress={openInApp} className="items-center rounded-xl bg-[#3B7DD8] px-6 py-3 active:opacity-80">
                  <Text className="text-sm font-semibold text-white">Open in Our Atlas</Text>
                </Pressable>
                <Text className="text-center text-xs text-[#52525C]">
                  {inviter
                    ? `Install the app, sign up, and you’ll land right here — with ${inviter.name} one tap away.`
                    : 'Install the app, sign up, and you’ll land right here.'}
                </Text>
              </View>
            )}
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}
