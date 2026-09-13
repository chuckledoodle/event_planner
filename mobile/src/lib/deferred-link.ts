// Deferred deep links: an invite token or profile code that arrived before
// the app was installed (or before sign-in) and must survive until the
// right moment -- the Settings phone field for invites, first landing for profiles.
//
// Two sources:
//   1. The app itself opening /invite/<token> or /p/<code> while signed out.
//   2. The web landing page writing `ouratlas:invite:<token>` /
//      `ouratlas:profile:<code>` to the clipboard before sending the visitor
//      to the App Store. Reading the clipboard triggers the iOS paste prompt,
//      so it's only attempted from an explicit user tap (see onboarding).
//
// Storage is AsyncStorage, same best-effort stance as last-auth-provider.

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';

export type DeferredLink =
  | { kind: 'invite'; token: string }
  | { kind: 'profile'; code: string };

const KEY = 'deferred_link';
const CLIPBOARD_RE = /^ouratlas:(invite|profile):([A-Za-z0-9-]{8,})$/;

export function clipboardPayload(link: DeferredLink): string {
  return link.kind === 'invite' ? `ouratlas:invite:${link.token}` : `ouratlas:profile:${link.code}`;
}

export function parseClipboardPayload(text: string): DeferredLink | null {
  const m = CLIPBOARD_RE.exec(text.trim());
  if (!m) return null;
  return m[1] === 'invite' ? { kind: 'invite', token: m[2] } : { kind: 'profile', code: m[2] };
}

export async function stashDeferredLink(link: DeferredLink): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(link));
  } catch {
    // ignore
  }
}

export async function peekDeferredLink(): Promise<DeferredLink | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as DeferredLink) : null;
  } catch {
    return null;
  }
}

export async function clearDeferredLink(): Promise<void> {
  try {
    await AsyncStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}

/** Cheap and prompt-free: does the clipboard hold *any* text right now? */
export async function clipboardMightHoldLink(): Promise<boolean> {
  try {
    return await Clipboard.hasStringAsync();
  } catch {
    return false;
  }
}

/**
 * Read + parse + stash + clear. Triggers the iOS paste prompt, so call it
 * only from a user gesture. Returns what was found, or null.
 */
export async function claimDeferredLinkFromClipboard(): Promise<DeferredLink | null> {
  try {
    const text = await Clipboard.getStringAsync();
    const link = parseClipboardPayload(text);
    if (!link) return null;
    await stashDeferredLink(link);
    await Clipboard.setStringAsync('');
    return link;
  } catch {
    return null;
  }
}
