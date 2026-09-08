// Build-time feature gates.
//
// These are plain constants rather than remote flags: everything they gate
// is JavaScript, so flipping one ships via `eas update` (plus the usual web
// redeploy) with no new native build and no App Store review.

/**
 * Phone-number capture + SMS verification in Settings and onboarding.
 *
 * ON since 2026-09-08: Twilio Verify is the Supabase Auth SMS provider on dev
 * (`[auth.sms.twilio_verify]` in supabase/config.toml). Prod follows once its
 * config is pushed. Contact matching hashes phone numbers only while this is
 * on -- with it off, user_phones is necessarily empty and a phone hash could
 * never match. Test without sends via `[auth.sms.test_otp]` numbers.
 */
export const PHONE_VERIFICATION_ENABLED = true;
