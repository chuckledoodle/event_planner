# Our Atlas — Contact Sync & Friend Discovery

Stack: iOS (Swift) + Supabase (Postgres, Auth, Edge Functions). SMS via Supabase Auth phone provider set to Twilio Verify.

## What we're building
Find friends from phone contacts, invite the rest, share your profile by link/QR. SMS verification only for users who need it; invites verify for free. Replaces add-by-email (enumeration risk; email stays as a passive match key only).

## Rules
- Only hashes leave the phone. Server never stores contact lists.
- Hash = SHA-256 of the E.164 string (e.g. `+19085551234`) or lowercased trimmed email, hex-encoded lowercase, no salt. Client and server must produce identical output.
- `verified` is set by either a number-bound invite link or an SMS code. One flag, two paths.
- Unverified users are matchable only if **both** people have each other's number.

## Flows
**Invited:** Alice picks Bob from contacts → link bound to Bob's number, sent from her Messages → Bob installs, signs up with that number → server finds the pending invite by number hash → verified, no code, Alice auto-added as friend → Alice gets "Bob joined" notification; his row on her Find Friends flips Invited → Friend → Bob syncs, sees others.

Note: the number lookup does the real work. Deferred deep linking only powers the "Alice invited you" welcome screen before signup — optional.

**Organic:** signs up, enters number (unverified, no code yet) → syncs → sees verified users + mutual matches. If results are thin, nudge: "N friends found — verify so friends can find you" → SMS code → verified. Also available anytime from Find Friends/settings.

**Find Friends screen:** On Our Atlas (Add) · Not on Our Atlas (Invite → Messages) · New since last sync.

**Verified status (visible to the user only):** Settings → Phone shows number + "Verified" or "Not verified · Verify." Find Friends shows the post-sync nudge, then a quiet persistent row if dismissed. No badge on public profile. Copy frames it as "friends who have your number can find you," never "unverified account."

**Profile share:** random-code link (`ouratlas.world/p/<code>`) + QR. If app installed, Universal Link opens the profile. If not, a web page shows first name + photo + "Open in Our Atlas" (App Store) and drops the clipboard token so they land on the profile after install. Code is 16+ chars, `noindex`, rotatable from settings; optional "hide my link" toggle.

## Data
`profiles` (1:1 with `auth.users`): `phone_e164` (encrypted), `phone_hash` (unique when verified), `email_hash`, `verified`, `discoverable_by_contacts`, `profile_code`
`invites`: `token`, `inviter_id`, `target_phone_hash`, `expires_at` (14d), `redeemed_by`
`contact_edges`: `from_user_id`, `to_user_id` (user IDs only, for the mutual rule)

## Supabase implementation
- **Tables** above in Postgres with RLS. `phone_e164` readable only via service role. App-level `verified` lives in `profiles`, separate from `auth.users.phone_confirmed_at`.
- **`create_invite(target_phone_hash)`** — RPC. Returns token + link.
- **`set_phone(phone, invite_token?)`** — Edge Function (service role). Normalizes to E.164, stores number + hash. If token valid and hash matches: set `verified`, create friendship, redeem invite, notify inviter. Else store unverified.
- **SMS OTP** — Supabase Auth phone change flow: `updateUser({ phone })` → `verifyOtp({ type: 'phone_change' })`. On success, a trigger on `auth.users.phone_confirmed_at` sets `profiles.verified`. `profiles.phone_e164` is the source of truth; `auth.users.phone` is only used for the OTP flow. Supabase Auth rate limits on, plus a per-user daily send cap enforced in an Edge Function that fronts the OTP request. US-only enforced in `set_phone`. Unique index on `phone_hash where verified`.
- **`match_contacts(phone_hashes[], email_hashes[])`** — RPC (`security definer`). Returns minimal profiles for verified OR mutual-edge matches, excluding self/friends/blocks/non-discoverable. Upserts `contact_edges`. Logs count only. Cap 5,000 hashes; rate-limit 5 calls/day/user via a small table.
- **Profile page** — static site on ouratlas.world (Cloudflare Pages/Vercel) that calls a public Edge Function `profile_by_code(code)` returning first name + photo URL. Same site hosts `apple-app-site-association` and the invite landing page (clipboard token → App Store).
- **`rotate_profile_code()`** — RPC.
- **Remove** the email lookup RPC/endpoint.

## iOS
- Contacts permission (`.limited` = ok) → fetch phones/emails only → E.164 via PhoneNumberKit → SHA-256 → upload
- Sync: first launch, >24h, pull-to-refresh, `BGAppRefreshTask` (local notif on new matches)
- Invite: `MFMessageComposeViewController` prefilled
- Welcome screen: clipboard token. Invite web page copies `ouratlas:<token>` before App Store redirect; on first launch check `hasStrings`, show a "Tap Allow to see who invited you" screen, read, resolve, clear. Revisit Branch only if decline rate is high.

## Cost
Twilio Verify at launch (~$0.06 per SMS verification), moving to a verified toll-free number (~$0.011) once approved. Invited users cost nothing.

## Twilio toll-free (Charlie, manual — not for Claude Code)
Verify uses Twilio's own numbers at $0.05 + SMS per verification. Sending OTPs from your own verified toll-free number drops that to ~$0.011 per code + ~$2/mo for the number. Verification takes days to a few weeks, so start it now and ship on Verify. Prerequisite: ouratlas.world must be live with privacy policy and terms pages before submitting.

**Setup now (~1 hour, then wait)**
1. Upgrade Twilio account to paid (trial accounts can't submit).
2. Trust Hub → create Primary Customer Profile. Business info, EIN (now required; sole-proprietor path exists if no EIN), contact name/email/phone.
3. Buy a US toll-free number (833/844/855/866/877/888).
4. Submit Toll-Free Verification for that number. Use case: 2FA / OTP. Provide: business website (ouratlas.world), privacy policy URL, terms URL, opt-in description ("User enters phone number in app and taps Verify"), monthly volume estimate, sample message ("Your Our Atlas code is 123456. Expires in 10 min."), help/stop keywords handled.
5. Wait. Check status in Console; fix and resubmit if rejected. Do nothing else until Verified.

**Switch after Verified**
- Create a Twilio Messaging Service containing the toll-free number.
- In Supabase Auth → Phone provider, change from Twilio Verify to Twilio (Programmable Messaging) with that Messaging Service SID. Supabase generates and checks codes itself; no app code changes.
- Set the SMS template ("Your Our Atlas code is {{ .Code }}").
- Twilio Messaging Geo-Permissions: US only. Confirm STOP/HELP auto-replies are on.
- Watch delivery rate for a week; keep the Verify config handy to flip back.


## Also
- **Existing users:** on first launch after update, prompt to add a phone number (stored unverified) so they can be found. Skippable, with a persistent nudge on Find Friends.
- **"Bob joined" notification:** push to the inviter if push is wired; otherwise in-app only.
- **Account deletion:** remove phone/email hashes, profile code, invites sent, and all `contact_edges` in either direction.
- **App Review:** use Supabase Auth's test phone numbers with fixed OTPs so reviewers can verify without SMS.
- **Remove** the add-by-email UI along with its endpoint.
- **Privacy label:** parked until the submission that includes this feature.

