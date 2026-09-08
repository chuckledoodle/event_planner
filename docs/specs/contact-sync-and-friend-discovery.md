# Our Atlas — Contact Sync & Friend Discovery

Status: **spec, approved direction 2026-09-08.** Supersedes the "v1 cuts" list in
[`add-friends-from-contacts.md`](add-friends-from-contacts.md); that doc remains the record of what
already ships on `fix/1.0.2-polish` (schema, hashing, OTP flow, `match-contacts`).

Stack: **Expo SDK 57 / React Native** (not Swift) + Supabase (Postgres, Auth, Edge Functions).
Web = the same Expo app exported statically to Vercel, served at **`ouratlas.world`** (see Domain).
SMS via Supabase Auth phone provider: Twilio Verify now, toll-free later (`docs/stack.md`).

## What we're building
Find friends from phone contacts, invite the rest by number-bound link, share your profile by
link/QR. SMS verification only for users who need it; invited users verify for free.
**Removes add-by-email** (enumeration affordance; email stays a passive match key).

## Rules
- Only hashes leave the phone. Server never stores contact lists or non-matches.
- Hash = lowercase hex SHA-256 of the E.164 string (`+19085551234`) or `lower(trim(email))`, no
  salt. **Already implemented and byte-verified** in `mobile/src/lib/{phone,email}.ts` and the
  DB (`user_phones_set_sha256()`, `users.email_sha256`). Reuse; never re-derive.
- A number is matchable **only when verified**. Verified = SMS code **or** number-bound invite.
  One mirror table (`user_phones`), two ways in. **No unverified matching, no mutual-contact rule,
  no `contact_edges`** — an attacker controls their own contact list, so "both have each other's
  number" does not stop impersonation. Unverified numbers are not stored at all.
- Email is always matchable (every account has one; `users.email` is already readable to
  signed-in users, so the hash adds no exposure).

## Flows
**Invited:** Alice picks Bob from "Not on Our Atlas" → `create_phone_invite(target_phone_sha256)`
returns a token → link `https://ouratlas.world/invite/<token>` opens in Messages prefilled
(`expo-sms`) → Bob installs, signs up, enters his number on the phone step with the token present
→ `redeem-phone-invite` Edge Function checks `sha256(number) == invite.target_phone_sha256`, then
`auth.admin.updateUserById(bob, { phone, phone_confirm: true })` → the **existing trigger** mirrors
it into `user_phones` (single write path preserved) → friendship created, invite redeemed, Alice
notified "Bob joined"; her row flips Invited → Friend. Hash mismatch → invite ignored, normal OTP.
The token, never the hash or number, is in the URL. Deferred deep link (clipboard) only powers the
"Alice invited you" welcome screen — optional, see iOS.

**Organic:** signs up → optional phone step → OTP (Verify) → verified → syncs → sees matches.
Skipping the phone step is allowed; contact sync still finds *others* (they're verified), the user
just can't be found by number. Nudge after sync: "N friends found — verify your number so friends
can find you." Available anytime from Find Friends / Settings.

**Find Friends screen** (replaces the contacts card in Profile → Friends):
On Our Atlas (Add) · Not on Our Atlas (Invite → Messages) · New since last sync.
Invited rows persist (from `invite_links` where `redeemed_by is null`).

**Verified status (visible to the user only):** Settings → Phone shows number + "Verified" (it can
only exist verified) or "Add your number." Find Friends shows the nudge, then a quiet persistent row
if dismissed. No badge on public profile. Copy: "friends who have your number can find you," never
"unverified account."

**Profile share:** `https://ouratlas.world/p/<code>` + QR (`react-native-qrcode-svg`, uses the
`react-native-svg` already installed). App installed → Universal Link opens the profile sheet.
Not installed → web page shows first name + photo + "Open in Our Atlas" (App Store), writes the
clipboard token on tap. Code ≥ 16 chars base62, `noindex`, rotatable, "hide my link" toggle.

## Data (delta from what ships today)
Existing, keep: `users` (`is_discoverable`, `email_sha256` generated), `user_phones`
(`phone_e164`, `phone_sha256` unique, owner-only RLS, written **only** by `sync_verified_phone`),
`friendships`, `invite_links` (`token`, `user_id`).

- `invite_links` **+** `target_phone_sha256 text null`, `expires_at timestamptz null` (14d for
  phone invites), `redeemed_by uuid null`. Rows with null target stay the generic share link.
- **New `profile_links`** (`user_id` pk, `code text unique`, `enabled bool`): owner-only RLS.
  Not on `users` — that table is world-readable to signed-in users, which would let anyone
  enumerate every code and defeat "hide my link."
- Phone stays in `user_phones`, **not** on the profile table (see CLAUDE.md "Decisions"). No
  separate `verified` flag: existence of the `user_phones` row *is* verified.

## Supabase implementation
- **`create_phone_invite(target_phone_sha256)`** — RPC, security definer, caller = inviter.
  Reuses an unexpired unredeemed row for the same (inviter, target). Returns token.
- **`redeem-phone-invite`** — Edge Function (service role; needed for `auth.admin`). Input
  `{ token, phone }`. Normalize → hash → compare → `updateUserById(phone_confirm: true)` →
  insert friendship (accepted) → set `redeemed_by` → push to inviter via existing `_shared/push.ts`.
  Rejects if the number is already on another account (GoTrue uniqueness). US-only enforced here
  and in `PhoneNumberField`.
- **SMS OTP** — unchanged: `auth.updateUser({ phone })` → `verifyOtp({ type: 'phone_change' })`
  → trigger. Rate limiting = Supabase Auth built-ins + Twilio Verify fraud guard. **No fronting
  Edge Function** for OTP sends (the client calls GoTrue directly; a front would need admin
  privileges for no gain).
- **`match-contacts`** — Edge Function, exists. Keep 1000 hashes/request with client chunking (the
  5,000 cap is unnecessary). Move the in-memory rate limit to a small `contact_sync_log`
  (`user_id`, `synced_at`) table: 5 syncs/day/user, and it doubles as "last sync" for the
  "New since last sync" section. Logs counts only.
- **`profile_by_code(code)`** — RPC, security definer, anon-callable: returns `{ name, photo }`
  for enabled codes only. **`rotate_profile_code()`**, **`set_profile_link_enabled(bool)`** — RPCs.
- **Web pages** — Expo Router routes in the same app: `/p/[code]` (new), `/invite/[token]`
  (exists; extend to store the token for the phone step and show the welcome screen). Static
  export → runtime fetch via anon key. `mobile/public/apple-app-site-association` + `assetlinks.json`
  **exist** (served via root `vercel.json`); add the `/p/*` path and re-check the app ID.
- **Remove add-by-email**: delete `EmailSearch` + its section. **Limitation:** this removes the
  affordance, not the capability — `users` still has a blanket authenticated SELECT policy, so a
  signed-in caller can query by email via PostgREST. Closing that means replacing the blanket policy
  with column-scoped access; tracked in `future-work.md`, not in this spec.
- **`delete-my-account`** (exists) — also delete `profile_links`, invites sent, invites received.

## Mobile (Expo)
- Contacts: `expo-contacts` `Contact.getAll()` (limited access ok) → phones+emails only →
  `toE164` / `normalizeEmail` → SHA-256 (`expo-crypto`) → `match-contacts`. Exists.
- Sync triggers: first open of Find Friends, >24h since `contact_sync_log`, pull-to-refresh.
  Background sync (`expo-background-task`, iOS decides cadence, ≥15 min) + local notification on
  new matches — **phase 3**, not v1.
- Invite: `expo-sms` `sendSMSAsync([number], text)` — Messages opens prefilled; user taps send.
  Native module → needs a build (folded into 1.0.2).
- Welcome screen via clipboard: web page writes `ouratlas:<token>` on the App Store button tap
  (must be a user gesture). First launch: `expo-clipboard` `hasStringAsync()` → show "Tap Allow to
  see who invited you" → `getStringAsync()` (iOS paste prompt) → resolve → clear. Revisit Branch
  only if decline rate is high.
- Universal Links: `ios.associatedDomains` gains `applinks:ouratlas.world` **alongside** the
  existing `.vercel.app` entry; Android `intentFilters` host likewise. Native → 1.0.2 build.

## Domain (prerequisite, do first)
`ouratlas.world` (Porkbun, bought 2026-08-27) must be live before the 1.0.2 build because
`associatedDomains` and the AASA file are baked into / validated against the binary, and Twilio
toll-free verification wants a real site with privacy + terms. Full ordering + the "URL-base flip
must trail the binary" trap: `future-work.md` "Custom domain". Decisions taken here:
- Canonical host: **apex `ouratlas.world`** (matches the links above; `www` redirects to apex).
- DNS: **move nameservers to Vercel** so records are CLI-manageable; no Porkbun API creds exist.
- `event-planner-plum-chi.vercel.app` keeps serving (1.0.1 binaries only recognise that host).
- Supabase auth redirect allow-lists (dev + prod) gain the new host.
- 1.0.1 users who tap an `ouratlas.world` link land on the web page, not the app — acceptable
  degrade, and only until they update.

## Cost
Twilio Verify at launch (~$0.06 per SMS verification), moving to a verified toll-free number
(~$0.011) once approved. Invited users cost nothing.

## Twilio toll-free (Chuck, manual — not for Claude Code)
Verify uses Twilio's own numbers. Sending OTPs from your own verified toll-free number drops the
cost to ~$0.011 per code + ~$2/mo. Verification takes days to weeks; start now, ship on Verify.
Prerequisites: **paid (upgraded) account — trial accounts cannot submit**; ouratlas.world live with
privacy + terms pages.

**Setup now (~1 hour, then wait)**
1. Upgrade the Twilio account.
2. Trust Hub → Primary Customer Profile. A business registration number (EIN) is required since
   January 2026; the sole-proprietor exception applies if you truly have none.
3. Buy a US toll-free number (833/844/855/866/877/888).
4. Submit Toll-Free Verification. Use case: 2FA / OTP. Website `https://ouratlas.world`, privacy +
   terms URLs, opt-in description ("User enters their phone number in the app and taps Send code"),
   lowest volume bracket, sample message "Your Our Atlas code is 123456. Expires in 10 min."
5. Wait; fix and resubmit if rejected.

**Switch after Verified** (config, no app change): Messaging Service with the number → flip
`[auth.sms.twilio]` on and `[auth.sms.twilio_verify]` off in `supabase/config.toml` → push →
template "Your Our Atlas code is {{ .Code }}" → Geo-Permissions US only → STOP/HELP on → watch
delivery a week; Verify config stays ready to flip back.

## Also
- **Existing users:** first launch after update, if no `user_phones` row: skippable prompt to add
  + verify a number; persistent quiet row on Find Friends after dismissal.
- **"Bob joined" notification:** push via `_shared/push.ts` (wired); in-app row regardless.
- **App Review:** `[auth.sms.test_otp]` numbers (exist) so reviewers verify without SMS.
- **Privacy label:** Contacts + Phone Number already in `app.json`; App Store Connect questionnaire
  at the 1.0.2 submission.

## Phasing
1. **Domain live** (DNS, Vercel, Supabase allow-lists, AASA). Web-only, safe now.
2. **Verify live** on dev → prod; `PHONE_VERIFICATION_ENABLED = true`. Builds supply.
3. **1.0.2 build:** invites (schema + RPC + Edge Function + `expo-sms`), Find Friends screen,
   remove add-by-email, profile links + QR + `/p/[code]` + clipboard welcome, `associatedDomains`.
4. **After 1.0.2 is live:** flip `INVITE_BASE` / `EVENT_URL_BASE` to `ouratlas.world` (OTA).
5. **Later:** background sync + local notifications; column-scoped `users` policy.
