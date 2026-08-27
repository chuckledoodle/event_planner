# Spec: Add Friends from Contacts

Status: **proposed** (2026-08-27). Post-launch growth feature.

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
- **Signup/onboarding:** add optional phone field; normalize to E.164 (assume `+1`/US default), store on `users`.
- **Migration:** `users.phone_e164` + `users.phone_sha256` (indexed), trigger-populated.
- **Edge Function `match-contacts`:** JWT-verified; input `{ hashes: string[] }` (chunk if large); returns `{id,name,profile_photo_url}` where `phone_sha256 = ANY(hashes)` AND `is_discoverable` AND not self/friend/pending/blocked. Never stores input, never returns non-matches, rate-limited.
- Reuses existing `is_discoverable`, block model, friend-requests, invite links.

## Key risk
**Phone normalization must be identical on both sides** (contact book ↔ stored). Use `libphonenumber-js`; contacts missing a country code → assume `+1`. Mismatched formats = missed matches.

## Privacy / App Store
On-device hashing; only hashes leave the phone; non-matches never stored. Purpose strings (`NSContactsUsageDescription`, `READ_CONTACTS`). Update privacy policy + App Store/Play labels: now collecting **phone number** + **contacts (find friends, not tracking)**.

## Effort
~2–3.5 days: backend (migration + fn) ½–1d; mobile (phone field, permission UX, find-friends screen) 1–2d; legal ½d.

## v1 cuts
- Phone **verification** (SMS OTP) — collect unverified for now; add later if abuse appears.
- Bulk SMS invite-all (spam/Apple risk) — invite = simple share link.
- Email matching / background re-sync.
