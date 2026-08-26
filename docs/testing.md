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
