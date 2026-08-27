# Spec: Add Friends from Contacts

Status: **proposed** (2026-08-27). Post-launch growth feature — not a launch blocker.

## Goal
Let a user find which of their phone contacts are already on Our Atlas (to friend them) and invite the ones who aren't. A low-friction way to bootstrap the friend graph, especially at onboarding. Prior art: Strava, Duolingo, Instagram, Venmo.

## Scope & platform
- **Native (iOS/Android) only.** Browsers have no contacts API, so this lives in the Expo app. (Fine — the native app is the primary product; web is the fallback.)
- Match on **email**, not phone. Auth is email / Sign in with Apple / Google, and there is **no phone number on file** (no `phone` column). A future option is to collect phone at signup for higher match rates.

## User flow
1. **Entry points:** (a) onboarding, right after profile setup; (b) Profile → Friends, a "Find friends from contacts" button.
2. **Soft pre-permission screen** (explains why + what happens) *before* the OS prompt — best practice, avoids a permanent "Don't Allow".
3. On accept → request Contacts permission (`expo-contacts`), read contacts **on device**.
4. Normalize + **SHA-256 hash** each contact email on device. Send **only the hashes** (never raw contacts) to an Edge Function.
5. Edge Function returns the subset that maps to **discoverable** Atlas users (name + avatar + user id). It **never** returns non-matches and **never** stores the uploaded hashes.
6. UI: "**N people you know are on Our Atlas**" → each with an **Add friend** button (reuses the existing friend-request flow). Optional: "**Invite others**" → share the existing invite link for contacts not on Atlas.

## Backend design
- **Email hash column.** Migration adds `users.email_sha256 text` (indexed), populated by a trigger on insert/update of `email`, hashing `lower(trim(email))`. This lets us match without ever comparing raw emails, and keeps matching fast.
- **Edge Function `match-contacts`** (`supabase/functions/match-contacts/`):
  - Input: `{ hashes: string[] }` (cap length, e.g. ≤ 2000; chunk client-side if larger).
  - Verifies the caller JWT.
  - Returns users where `email_sha256 = ANY(hashes)` **AND** `is_discoverable = true` **AND** not the caller **AND** not already friends/pending **AND** not blocked (either direction). Returns only `{ id, name, profile_photo_url }`.
  - Rate-limited; does not persist the input.
- **Reuse existing flows:** friend requests (existing send-request path) and invite links (`redeem_invite_link` RPC + `/invite/[token]`).
- Respects the existing `is_discoverable` flag (added 2026-08-10) and the block model (`user_blocks`).

## Privacy & App Store
- Explicit consent + purpose strings: iOS `NSContactsUsageDescription`, Android `READ_CONTACTS`.
- **On-device hashing**; only hashes leave the device; non-matches are never stored or returned; uploaded hashes are not persisted.
- Update the **privacy policy** (`/privacy`) + the **App Store privacy label** (Contacts → used for "find friends", not linked to identity, not used for tracking) + Android Data Safety form.
- Only surface users who opted in via `is_discoverable`.

## Effort (rough)
- **Backend:** 1 migration (`email_sha256` column + backfill + trigger + index) + 1 Edge Function (`match-contacts`). ~½–1 day.
- **Mobile:** `expo-contacts` + permission/pre-permission UX + a "Find friends" screen wired to existing friend-request + invite flows. ~1–2 days.
- **Legal:** privacy policy + App Store/Play data labels. ~½ day.

## Open decisions
1. **Email-only now**, or also collect phone at signup for phone-matching later? (Email-only is the MVP.)
2. **Auto-prompt at onboarding** vs an opt-in button only? (Recommend: offer it at onboarding, skippable.)
3. **Invite non-users in v1**, or defer the invite-all flow to v2? (Recommend: v1 = show matches + Add; invite = simple share link, defer bulk-invite.)

## Not doing (v1)
- Bulk "invite all non-users" via SMS blasts (spam risk, Apple scrutiny).
- Phone-number matching (no phone on file yet).
- Continuous/background contact re-sync (one-shot on user action).
