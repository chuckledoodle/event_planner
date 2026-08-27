# Spec: Add Friends from Contacts

Status: **implemented** (2026-08-27) on `feat/add-friends-from-contacts`. Backend live on dev. Needs an `eas build` (native modules) before device testing; not yet on prod.

## What
Find which of a user's phone contacts are on Our Atlas → friend them; invite the rest. Bootstraps the friend graph at onboarding. Native-only (browsers have no contacts API).

## Decisions
- **Match by phone number** (normalized to E.164).
- **Collect phone at signup/onboarding** (optional field) so it's on file by the time this ships. Worth adding to signup **now** so data accumulates from launch.

## Flow
1. Entry: onboarding + Profile → Friends ("Find friends from contacts").
2. Soft explainer → Contacts permission (`expo-contacts`).
3. Read contacts on-device → normalize phones to E.164 → **SHA-256 hash** → send only hashes to an Edge Function.
4. Function returns matches (discoverable users only) → "N people you know are on Our Atlas" with **Add friend** (reuses friend-request flow); non-matches → **Invite** via existing invite link.

## Backend
- **Signup/onboarding:** optional phone step after the name step; normalized to E.164 (`+1`/US default).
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

**Open risk — unverified numbers.** `user_phones.phone_sha256` is deliberately *not* unique: with
no SMS verification, a unique constraint would let a squatter permanently lock the real owner out
of their own number. Consequence: two accounts can claim one number and both surface as matches.
Add `unique (phone_sha256)` in the same migration that adds verification.

## Privacy / App Store
On-device hashing; only hashes leave the phone; non-matches never stored. Purpose strings (`NSContactsUsageDescription`, `READ_CONTACTS`). Update privacy policy + App Store/Play labels: now collecting **phone number** + **contacts (find friends, not tracking)**.

## Effort
~2–3.5 days: backend (migration + fn) ½–1d; mobile (phone field, permission UX, find-friends screen) 1–2d; legal ½d.

## v1 cuts
- Phone **verification** (SMS OTP) — collect unverified for now; add later if abuse appears.
- Bulk SMS invite-all (spam/Apple risk) — invite = simple share link.
- Email matching / background re-sync.
- Per-contact invite rows. Non-matches are covered by the existing share-link card rather than a
  per-contact list, so the client never needs the server to tell it which hashes missed.
