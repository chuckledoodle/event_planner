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

/**
 * "More sharing options" on the event share sheet (system share sheet with
 * an event URL).
 *
 * OFF since 2026-09-12: there is no web page and no in-app route for
 * `/events/<id>`, so the link 404s for non-users and opens an unmatched
 * route for users. In-app sharing (event_shares → My Plans inbox) is
 * unaffected. Turn on once the event landing page + route exist; flip
 * `EVENT_URL_BASE` in share-sheet-content.tsx to ouratlas.world at the
 * same time.
 */
export const EXTERNAL_EVENT_SHARE_ENABLED = false;
