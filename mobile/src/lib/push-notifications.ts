// Push notification setup helpers. Registers Expo push token with our
// notification_tokens table so the send-push Edge Function can find it.
//
// Permission strategy: request on sign-in after the profile loads (light
// enough moment that users mostly accept). If denied, no re-prompting —
// the user can enable later in iOS Settings.

import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { supabase } from './supabase';

// Foreground behavior: nothing. A push that arrives while the app is open
// is dropped (no banner, no Notification Center entry, no sound), matching
// the iOS default and what social apps do -- the Friends panel and share
// inbox already update live, so a banner over them was redundant and could
// trail an action the user had already taken (friend request accepted
// before its push landed, 2026-09-13). Background + killed are unaffected.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: false,
    shouldShowList: false,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/**
 * Request notification permission and register the resulting Expo push
 * token with our backend. Idempotent: safe to call on every sign-in;
 * upserts the (user_id, token) row.
 *
 * Returns the token string on success, null on permission-denied or any
 * other failure (network, unsupported device).
 */
export async function registerPushToken(userId: string): Promise<string | null> {
  // Push doesn't work in the iOS simulator or web.
  // NB: expo-constants dropped `isDevice` in SDK 50; use expo-device.
  if (!Device.isDevice && Platform.OS === 'ios') return null;
  if (Platform.OS === 'web') return null;

  try {
    const { status: existing } = await Notifications.getPermissionsAsync();
    let status = existing;
    if (existing !== 'granted') {
      const { status: requested } = await Notifications.requestPermissionsAsync();
      status = requested;
    }
    if (status !== 'granted') return null;

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      Constants.easConfig?.projectId;
    if (!projectId) {
      console.warn('[push] no EAS projectId — token registration skipped');
      return null;
    }

    const tokenResp = await Notifications.getExpoPushTokenAsync({ projectId });
    const token = tokenResp.data;

    const { error } = await supabase
      .from('notification_tokens')
      .upsert(
        {
          user_id: userId,
          token,
          platform: Platform.OS === 'ios' ? 'ios' : 'android',
          last_used_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,token' },
      );
    if (error) console.warn('[push] token upsert error:', error);
    return token;
  } catch (e) {
    console.warn('[push] registerPushToken failed:', e);
    return null;
  }
}

/** A tap on one of our notifications: the request id (to handle it once)
 *  and the payload's `data` (caller routes on `data.type`). */
export type NotificationTap = { id: string; data: Record<string, unknown> };

// Plain taps only: a custom action button would carry its own identifier.
function toTap(response: Notifications.NotificationResponse): NotificationTap | null {
  if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return null;
  return {
    id: response.notification.request.identifier,
    data: (response.notification.request.content.data ?? {}) as Record<string, unknown>,
  };
}

/**
 * The most recent tap on a notification, from any app state.
 *
 * A tap that launched a killed app is delivered natively before any JS
 * listener exists, so the response listener alone misses it (TestFlight,
 * 2026-09-16: the app opened on Friends instead of the shared event). The
 * initial value reads that stored launch response; the listener covers
 * background and foreground taps after that. Same tap keeps the same id,
 * so the caller can handle each once and `clearNotificationTap()` after.
 * Web: expo-notifications has no emitter there; always null.
 */
export function useNotificationTap(): NotificationTap | null {
  const [tap, setTap] = useState<NotificationTap | null>(() => {
    if (Platform.OS === 'web') return null;
    try {
      const last = Notifications.getLastNotificationResponse();
      return last ? toTap(last) : null;
    } catch {
      return null;
    }
  });
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const next = toTap(response);
      if (next) setTap(next);
    });
    return () => sub.remove();
  }, []);
  return tap;
}

/** Forget the stored launch tap so a later remount doesn't replay it. */
export function clearNotificationTap(): void {
  if (Platform.OS === 'web') return;
  try {
    Notifications.clearLastNotificationResponse();
  } catch {
    // no emitter on this platform
  }
}

/** Sync the iOS app-icon badge count to a given number. */
export async function setBadgeCount(n: number): Promise<void> {
  try {
    await Notifications.setBadgeCountAsync(n);
  } catch {
    // ignore — some devices / permissions don't support it
  }
}
