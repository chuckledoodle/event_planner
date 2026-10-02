# Discover Date mode

Status: **merged to main (PR #40, 2026-10-01)**. Migration on dev + prod. Web live on ouratlas.world. Native: pending `eas update --environment production --channel production` (1.0.2). Not device-tested yet.

## What ships now
- Settings → Our Atlas → last row: "Discover Date mode" toggle + ⓘ explainer (spec copy). No "Remove dating profile" (dropped 2026-10-01); off = pause, row kept.
- First enable, one modal, three screens: opt-in (explainer + "not live yet" blurb) → Me (year born, gender) → Dating Preferences (genders, ages). Finish = toggle on. Close = nothing saved. (Two-step layout 2026-10-01; mock: claude.ai/artifact/7mL4CnsbEghXBgmdQE5CTo.)
- Toggle off = pause (`enabled=false`, filters kept). Row deleted only with the account (cascade).
- Date tab (native `heart.fill`, web `Heart`) between Discover and My Plans, only while enabled. Shows 6 template cards + "Not live yet" banner; Pass / Interested / Going disabled.
- Status line under the toggle while gated: "Going live soon. We'll let you know when Discover Date opens."

## Plumbing
- `supabase/migrations/20261001120000_dating_profiles.sql`: `dating_profiles` (1 row/user, owner-only RLS). Not on `users` (world-readable to signed-in users). Birth year, not DOB. DB checks: 18+ by year, gender ∈ {woman, man, non_binary}, seeking non-empty subset, 18 ≤ age_min ≤ age_max ≤ 99.
- `mobile/src/lib/dating-profile.ts`: module store + `useDatingProfile` / `useDatingModeEnabled`; load, save (upsert, enables), pause/resume.
- `DISCOVER_DATE_LIVE = false` in `lib/features.ts` is the gate until a server-side pool check exists.

## Decisions (2026-10-01, Chuck)
- Own age = birth year only. Genders = Woman / Man / Non-binary; "show me" multi-select. Tab order Friends · Discover · Date · My Plans · Profile, web included. Live-soon notice = on the opt-in screen only (moved off the filter steps 2026-10-01). Section names: Me / Dating Preferences; labels Gender, Genders, Ages. No waitlist count shown; no "On the list" phrasing.

## Deferred
RFD ranking, pool rules (contact exclusion via mutual-contact edges, FoF toggle UI — column exists), gate threshold + server-side gate, push to waitlisted users, deck cadence + exploration slots, post-event prompt. See spec in PR / chat (2026-10-01).

## Next
1. `eas update --environment production --channel production` (Chuck).
2. Device test (toggle, opt-in, pause, remove, tab show/hide, web nav).
