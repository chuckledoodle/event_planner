# Spec: Add Friends from Contacts

Status: **implemented** (2026-08-27) on `feat/add-friends-from-contacts`. Backend live on dev. Needs an `eas build` (native modules) before device testing; not yet on prod.

## What
Find which of a user's phone contacts are on Our Atlas → friend them; invite the rest. Bootstraps the friend graph at onboarding. Native-only (browsers have no contacts API).

## Decisions
- **Match by phone number** (normalized to E.164) **and email** (`lower(trim(...))`).
  Email was a v1 cut, un-cut on 2026-08-27 — see "Email matching" below.
- **Collect phone at signup/onboarding** (optional field) so it's on file by the time this ships. Worth adding to signup **now** so data accumulates from launch.

## Flow
1. Entry: onboarding + Profile → Friends ("Find friends from contacts").
2. Soft explainer → Contacts permission (`expo-contacts`).
3. Read contacts on-device → normalize phones to E.164 and emails to `lower(trim(...))` → **SHA-256 hash** → send only hashes to an Edge Function.
4. Function returns matches (discoverable users only) → "N people you know are on Our Atlas" with **Add friend** (reuses friend-request flow); non-matches → **Invite** via existing invite link.

## Backend
- **Signup/onboarding:** optional phone step after the name step; normalized to E.164 (`+1`/US default), then SMS-verified.
- **Migration:** `public.user_phones` (1:1 extension table), `phone_sha256` indexed + trigger-populated.
  - **Deviation from the original plan:** phone does *not* live on `users`. `users` has a blanket
    `authenticated can read all profiles` SELECT policy plus a table-level `GRANT ALL`; RLS filters
    rows, not columns, so a phone column there is readable by every signed-in user. Hiding it would
    mean revoking the table-level SELECT and maintaining an explicit column allowlist forever.
- **Edge Function `match-contacts`:** JWT-verified; `{ hashes: string[] }`, max 1000/request (client chunks); returns `{id,name,profile_photo_url}` for discoverable users who aren't self / already-connected / blocked either way. Non-hex input is dropped, not fatal. Never stores input, never echoes non-matches. Rate limit is in-memory per isolate (10/min/user) — a speed bump, not a guarantee; move to a persisted counter if abused.
- Reuses existing `is_discoverable`, block model, friend-requests, invite links.

## Key risk — resolved
**Phone normalization must be identical on both sides.** Handled by routing every phone through
one `toE164()` in `mobile/src/lib/phone.ts` (`libphonenumber-js`, US default). Verified: 10 input
formats of the same number all collapse to `+12125550123`, address-book junk (`911`, `#5`,
`ext. 4021`, short codes) rejects to `null`, international numbers keep their own country code,
and the client digest matches the Postgres trigger's `encode(digest(...), 'hex')` byte-for-byte.

**~~Open risk — unverified numbers.~~ Closed** by SMS verification (below). `unique (phone_sha256)`
is now in place and safe, because ownership is proven before a row can exist.

## SMS verification (added 2026-08-27)

Runs on **Supabase Auth's phone-change flow**, not a hand-rolled OTP:
`auth.updateUser({ phone })` → `auth.verifyOtp({ type: 'phone_change' })`. GoTrue owns code
generation, expiry, resend throttling and attempt limits, and the confirmed number lands in
`auth.users`, which PostgREST never exposes.

**Enforcement is structural, not a query filter.** `public.user_phones` is written *only* by the
`sync_verified_phone` trigger (fed from `auth.users` post-confirmation); all client write policies
are dropped. An unverified number cannot enter the match table, so `match-contacts` needs no
"verified" predicate — noted in the function, since the filter must return if the write policies
ever do.

**Two GoTrue behaviours worth knowing** (both verified against dev, not assumed):
- It stores phone as **bare digits** (`12125550001`), *not* E.164. The trigger re-adds the `+`
  before hashing; without that, no client hash would ever match.
- It has **no "unset phone" operation** — the admin API silently ignores both `""` and `null`.
  Removal therefore goes through `public.remove_my_phone()`, a security-definer RPC scoped to
  `auth.uid()`. Without it, "remove your number" in the privacy policy would be a false claim.

**Phone matching is inert until then.** Verified-only means `user_phones` can only be written
after an OTP, so with no provider no user can register a number and phone matching returns nothing
for everyone. This is why email matching exists — see below.

**Gated off in the app.** `PHONE_VERIFICATION_ENABLED` in `mobile/src/lib/features.ts` is `false`,
so the phone field is hidden in Settings and onboarding and the client doesn't collect or transmit
contact phone hashes at all (they could only match an empty table). Everything native ships now, so
enabling it later is: provision provider → `supabase config push` → flip the constant → `eas update`.
No migration, no rebuild, no App Store review.

**Blocked on:** no SMS provider is provisioned. `supabase/config.toml` has the Twilio block stubbed
plus an `[auth.sms.test_otp]` map for testing. Real US sends additionally need **A2P 10DLC**
brand/campaign registration (days, business details). Until then the flow is code-complete but
cannot deliver a message.

## Privacy / App Store
On-device hashing; only hashes leave the phone; non-matches never stored. Purpose strings (`NSContactsUsageDescription`, `READ_CONTACTS`). Update privacy policy + App Store/Play labels: now collecting **phone number** + **contacts (find friends, not tracking)**.

## Effort
~2–3.5 days: backend (migration + fn) ½–1d; mobile (phone field, permission UX, find-friends screen) 1–2d; legal ½d.

## v1 cuts
- ~~Phone **verification** (SMS OTP)~~ — **no longer cut.** Implemented 2026-08-27; see below.
- Bulk SMS invite-all (spam/Apple risk) — invite = simple share link.
- ~~Email matching~~ — **no longer cut** (2026-08-27). Background re-sync is still cut.
- Per-contact invite rows. Non-matches are covered by the existing share-link card rather than a
  per-contact list, so the client never needs the server to tell it which hashes missed.


## Email matching (added 2026-08-27)

Phone matching has a supply problem: it needs an SMS provider *and* needs users to have added a
number, so it returns nothing early on. Email is on every account by construction, so matching on
it makes contact sync useful on day one.

- **`users.email_sha256`** — a `GENERATED ALWAYS AS ... STORED` column over
  `lower(btrim(email))`, indexed. Generated rather than trigger-maintained so it cannot drift
  from `email`, needs no backfill, and no client can write it.
- **On `users`, unlike phone.** `users` is world-readable to signed-in users, which disqualified a
  phone number. It's a non-issue for an email hash: `users.email` is *already* readable to that
  same audience, and the existing `EmailSearch` lets anyone look up any user by exact email.
  Batching that lookup adds no exposure that wasn't already there.
- **`match-contacts`** now takes `{ phoneHashes?, emailHashes? }` (combined cap 1000/request) and
  unions the two candidate sets before applying the same self / already-connected / blocked /
  `is_discoverable` filters. Results dedupe by user id, so one person matching on both appears once.

**Guarantee differs by identifier.** A phone hash resolves through `user_phones`, which only holds
SMS-verified numbers. An email hash resolves through the address on the account — provider-verified
for Google/Apple sign-in, unverified for password signups (`enable_confirmations = false`). That
weaker guarantee is pre-existing and shared with `EmailSearch`; contact matching doesn't widen it.

**Normalization verified**, same as phone: four casing/whitespace variants of one address converge
to a single string, junk (`foo@bar`, `@example.com`, `John Smith`) rejects, and the client digest
equals the DB's `email_sha256` byte-for-byte. Note `expo-contacts` names the field `address`, not
`email`.
