// Build-time feature gates.
//
// These are plain constants rather than remote flags: everything they gate
// is JavaScript, so flipping one ships via `eas update` (plus the usual web
// redeploy) with no new native build and no App Store review.

/**
 * Phone-number capture + SMS verification in Settings.
 *
 * ON since 2026-09-08: Twilio Verify is the Supabase Auth SMS provider on dev
 * (`[auth.sms.twilio_verify]` in supabase/config.toml). Prod follows once its
 * config is pushed. Contact matching hashes phone numbers only while this is
 * on -- with it off, user_phones is necessarily empty and a phone hash could
 * never match. Test without sends via `[auth.sms.test_otp]` numbers.
 */
export const PHONE_VERIFICATION_ENABLED = true;

/**
 * External event links on the share sheet: "Copy link" + the system share
 * sheet, both carrying /events/<id>?invite=<token>.
 *
 * ON since 2026-09-30: the /events/[id] route + anon event_invite_preview
 * RPC exist, and links use ouratlas.world (claimed by 1.0.2+ binaries).
 * Was OFF 2026-09-12 → 09-30 while the URL 404'd. In-app sharing
 * (event_shares → My Plans inbox) is independent of this flag.
 */
export const EXTERNAL_EVENT_SHARE_ENABLED = true;

/**
 * Discover Date mode is open (pool-density gate passed).
 *
 * OFF since 2026-10-01: the mode ships as a waitlist. Opting in creates a
 * dating_profiles row and shows the Date tab with placeholder cards; the
 * real deck, ranking and the push to waitlisted users land when this flips.
 * The gate becomes server-side once a pool exists; until then this constant
 * is the gate.
 */
export const DISCOVER_DATE_LIVE = false;
