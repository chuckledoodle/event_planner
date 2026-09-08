// Client wrappers for the friend-discovery plumbing: number-bound invites,
// profile share links, contact sync history. UI code calls these; nothing
// here renders. Spec: docs/specs/contact-sync-and-friend-discovery.md
//
// URL bases: these features are new in 1.0.2, the first binary that claims
// ouratlas.world in associatedDomains, so no older install can receive one
// of these links -- they can use the new host from day one. (The generic
// INVITE_BASE / EVENT_URL_BASE constants are a different story; see
// docs/future-work.md "Custom domain".)

import { supabase } from './supabase';

export const INVITE_URL_BASE = 'https://ouratlas.world/invite';
export const PROFILE_URL_BASE = 'https://ouratlas.world/p';

// ---------------------------------------------------------------------
// Number-bound invites
// ---------------------------------------------------------------------

type CreatePhoneInviteResult =
  | { status: 'success'; token: string; expires_at: string }
  | { status: 'already_redeemed'; redeemed_by: string }
  | { status: 'invalid' | 'unauthenticated' };

/** Mint (or reuse) an invite bound to a contact's phone hash; returns the link. */
export async function createPhoneInvite(
  targetPhoneSha256: string,
): Promise<{ url: string } | { error: string }> {
  const { data, error } = await supabase.rpc('create_phone_invite', { target_hash: targetPhoneSha256 });
  if (error) return { error: error.message };
  const result = data as CreatePhoneInviteResult;
  if (result.status !== 'success') return { error: result.status };
  return { url: `${INVITE_URL_BASE}/${result.token}` };
}

export type InvitePreview = {
  name: string;
  profile_photo_url: string | null;
  kind: 'generic' | 'phone';
  expired: boolean;
  redeemed: boolean;
};

/** Who is behind an invite token. Anon-safe, for landing pages + welcome. */
export async function invitePreview(token: string): Promise<InvitePreview | null> {
  const { data, error } = await supabase.rpc('invite_preview', { invite_token: token });
  if (error || !data) return null;
  return data as InvitePreview;
}

export type RedeemPhoneInviteResult =
  | { status: 'success'; inviter: { id: string; name: string; profile_photo_url: string | null } | null }
  | { status: 'mismatch' | 'invalid' | 'expired' | 'self' | 'phone_taken' | 'invalid_phone' }
  | { error: string };

/**
 * Try to verify `phone` via an invite token instead of an SMS code. A
 * 'mismatch' means the token wasn't for this number; the caller should fall
 * through to the normal OTP flow.
 */
export async function redeemPhoneInvite(token: string, phone: string): Promise<RedeemPhoneInviteResult> {
  const { data, error } = await supabase.functions.invoke<RedeemPhoneInviteResult>('redeem-phone-invite', {
    body: { token, phone },
  });
  if (error) return { error: error.message };
  return data ?? { error: 'Empty response' };
}

// ---------------------------------------------------------------------
// Profile share links
// ---------------------------------------------------------------------

export async function getOrCreateProfileCode(): Promise<string | null> {
  const { data, error } = await supabase.rpc('get_or_create_profile_code');
  return error ? null : (data as string);
}

export async function rotateProfileCode(): Promise<string | null> {
  const { data, error } = await supabase.rpc('rotate_profile_code');
  return error ? null : (data as string);
}

export async function getProfileLinkEnabled(userId: string): Promise<boolean> {
  const { data } = await supabase
    .from('profile_links')
    .select('enabled')
    .eq('user_id', userId)
    .maybeSingle();
  return (data?.enabled as boolean | undefined) ?? true;
}

export async function setProfileLinkEnabled(userId: string, enabled: boolean): Promise<boolean> {
  const { error } = await supabase.from('profile_links').update({ enabled }).eq('user_id', userId);
  return !error;
}

export function profileUrl(code: string): string {
  return `${PROFILE_URL_BASE}/${code}`;
}

export type PublicProfile = { id: string; name: string; profile_photo_url: string | null };

/** Anon-safe: works before sign-in, which the web landing page needs. */
export async function profileByCode(code: string): Promise<PublicProfile | null> {
  const { data, error } = await supabase.rpc('profile_by_code', { code_in: code });
  if (error || !data) return null;
  return data as PublicProfile;
}

// ---------------------------------------------------------------------
// Sync history
// ---------------------------------------------------------------------

/** When the caller last ran a contact sync, or null. Drives the >24h auto-sync rule. */
export async function getLastContactSync(userId: string): Promise<Date | null> {
  const { data } = await supabase
    .from('contact_sync_log')
    .select('synced_at')
    .eq('user_id', userId)
    .order('synced_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.synced_at ? new Date(data.synced_at as string) : null;
}
