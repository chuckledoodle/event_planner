// Build-time feature gates.
//
// These are plain constants rather than remote flags: everything they gate
// is JavaScript, so flipping one ships via `eas update` (plus the usual web
// redeploy) with no new native build and no App Store review.

/**
 * Phone-number capture + SMS verification in Settings and onboarding.
 *
 * OFF because no SMS provider is provisioned — see `[auth.sms.twilio]` in
 * supabase/config.toml and the SMS section of docs/stack.md. With no
 * provider, GoTrue cannot send a code, so the field would be a dead end:
 * the user types a number, taps "Send code", and it can only ever fail.
 *
 * Contact matching is unaffected. It matches on email as well as phone, and
 * email needs no provider — so the feature works today, just with narrower
 * reach until this is on.
 *
 * TO ENABLE: provision the provider, fill in `[auth.sms.twilio]`,
 * `supabase config push`, flip this to true, `eas update`. No migration and
 * no rebuild — the schema, trigger, RPC and Edge Function already ship.
 */
export const PHONE_VERIFICATION_ENABLED = false;
