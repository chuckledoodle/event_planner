# Testing

## Current state (post Phase 4 cutover, 2026-08-26)
- **Unit (root)**: Vitest (`npm test`) — pure functions in root `lib/`, no DB, ~150ms.
- **Mobile**: `cd mobile && npx tsc --noEmit` for types; `expo lint`.
- **E2E**: the old Playwright suite (`tests/e2e/`) tested Next.js web flows and was **removed with the Next.js app**. If end-to-end coverage is wanted for the Expo app, add Maestro or Detox (mobile) — not yet done.

## Unit tests (`tests/`)

| File | Covers |
|------|--------|
| `calendar-utils.test.ts` | `toLocalKey`, `formatTime` — midnight/noon, minute padding, AM/PM boundary |
| `event-categories.test.ts` | category classification / metadata mapping |
| `actions-validation.test.ts` | input validation rules (empty, whitespace, boundary lengths, past/invalid dates) as pure functions — no Supabase mock |

Run:
```
npm test              # once
npm run test:watch    # watch mode
```

These import root `lib/{calendar-utils,event-categories}.ts` + `types/database.ts` — the shared logic kept after the cutover. (41 tests passing as of 2026-08-26.)

## Not covered (known gaps)
- **Supabase RLS** — verify manually via dashboard (see `docs/rls-audit.md`).
- **Auth / OAuth** — third-party; validated manually.
- **App UI flows** — no automated e2e on the Expo app yet (Maestro/Detox candidate).
- Web smoke checks during the cutover were done ad-hoc via headless Playwright against deployed URLs (not committed).

## Integration suite (dev Supabase, real users) — added 2026-09-13

`npm run test:integration` (~20s). Seeds a fixed cast of 11 users on **dev** (`*@atlastest.example`,
two friend groups bridged by eve↔finn, ben `is_bridge=false`, ivy `is_discoverable=false`, zed a
stranger), then drives everything through the anon-key client **as each user** (their own JWT), so
RLS, RPCs and edge functions run exactly as the phone runs them. The service role is used only to
seed/clean. Refuses to run if `.env.local` points at prod.

Files in `tests/integration/`: `setup.ts` (cast, clients, helpers), `global-setup.ts` (reset +
seed once per run), `friends`, `privacy` (the adversary: what zed can/can't see or do), `rsvp-events`,
`links-invites`, `contacts-delete`. Files run serially; each cleans up what it creates.

**Run it before every migration push.** A privacy rule regressing shows up here first.
Known finding recorded in `links-invites.test.ts`: `redeem_invite_link` answers `phone_required`
before `self` for targeted invites (minor).

## Simulator + Maestro (drafts) — 2026-09-13

`tests/maestro/build-sim.sh` builds a Debug simulator app (adds the keychain entitlement Xcode omits
for ad-hoc simulator signing); `tests/maestro/run.sh` installs it and runs `tests/maestro/flows/`
against local Metro + the integration cast. `_connect-and-login.yaml` is proven (dev launcher →
URL → dev-menu dismissal → login form). Flows `01`–`06` are **drafts**: written, not yet green.
The app itself falls back to AsyncStorage for the session on simulator dev builds only
(`lib/supabase.ts`), and a storage failure no longer hangs the auth gate (`lib/auth.tsx`).
