// SMS verification for the phone number used by contact matching.
//
// Runs on Supabase Auth's phone-change flow rather than a hand-rolled OTP:
// GoTrue owns code generation, expiry, resend throttling and attempt limits,
// and the confirmed number lands in auth.users, which PostgREST never
// exposes. A trigger mirrors confirmed numbers into public.user_phones (see
// 20260827140000_phone_verification.sql) -- that mirror is the only thing
// match-contacts reads, so an unverified number can never produce a match.
//
// Nothing here writes public.user_phones directly; RLS forbids it.

import { supabase } from './supabase';

export type PhoneOpResult = { ok: true } | { ok: false; msg: string };

function describe(error: { message?: string; status?: number } | null, fallback: string): string {
  if (!error) return fallback;
  const raw = error.message ?? '';
  // GoTrue's raw strings leak implementation detail; translate the ones a
  // user can actually act on and pass anything else through.
  if (/rate|too many|seconds/i.test(raw)) {
    return 'Too many attempts. Wait a moment and try again.';
  }
  if (/expired/i.test(raw)) return 'That code expired. Send a new one.';
  if (/invalid|incorrect|token/i.test(raw)) return 'That code is incorrect.';
  if (/already registered|duplicate|unique/i.test(raw)) {
    return 'That number is already verified on another account.';
  }
  if (/provider|twilio|unverified|compliance|caller id/i.test(raw)) {
    // Twilio-side rejection (account restriction, carrier, etc.). Nothing the
    // user can fix from here; the raw text once showed a compliance notice.
    return "We couldn't text that number right now. Try again later.";
  }
  if (raw) console.warn('[phone-verification] unmapped auth error:', raw);
  return fallback;
}

/**
 * Start verification: GoTrue texts a code to `e164`. The number is not
 * attached to the account until verifyPhoneCode() succeeds.
 */
export async function sendPhoneCode(e164: string): Promise<PhoneOpResult> {
  const { error } = await supabase.auth.updateUser({ phone: e164 });
  return error ? { ok: false, msg: describe(error, 'Could not send the code') } : { ok: true };
}

/**
 * Confirm the code. On success GoTrue sets auth.users.phone +
 * phone_confirmed_at, and the DB trigger mirrors it into user_phones.
 */
export async function verifyPhoneCode(e164: string, token: string): Promise<PhoneOpResult> {
  const { error } = await supabase.auth.verifyOtp({
    phone: e164,
    token,
    type: 'phone_change',
  });
  return error ? { ok: false, msg: describe(error, 'Could not verify that code') } : { ok: true };
}

/**
 * Withdraw the number. GoTrue has no "unset phone" operation -- it ignores
 * both '' and null -- so this goes through a security-definer RPC scoped to
 * auth.uid(). Clearing phone_confirmed_at makes the trigger drop the
 * mirrored row, removing the user from contact matching.
 */
export async function removePhone(): Promise<PhoneOpResult> {
  const { error } = await supabase.rpc('remove_my_phone');
  return error ? { ok: false, msg: describe(error, 'Could not remove your number') } : { ok: true };
}

/** The caller's verified number, or null. Reads the RLS-scoped mirror. */
export async function getVerifiedPhone(userId: string): Promise<string | null> {
  const { data } = await supabase
    .from('user_phones')
    .select('phone_e164')
    .eq('user_id', userId)
    .maybeSingle();
  return (data?.phone_e164 as string | undefined) ?? null;
}
