# Testing

## Stack
- **Unit**: Vitest (`npm test`) — pure functions, no DB
- **E2E**: Playwright (installed, no config yet) — needs running server + auth

## Unit tests (`tests/`)

| File | Covers | Key edge cases |
|------|--------|----------------|
| `nyc-events.test.ts` | `stripHtml` | Tags, HTML entities (&amp; &nbsp; &ldquo; etc), numeric entities, whitespace collapse |
| `ticketmaster-events.test.ts` | `zipToBorough`, `bestImage` | All 9 borough prefixes, unknown/undefined ZIP; 16_9 preference, fallback flag, missing width |
| `calendar-utils.test.ts` | `toLocalKey`, `formatTime` | Midnight/noon edge, minute padding, AM/PM boundary |
| `actions-validation.test.ts` | Input validation rules from `createUserEvent` + `updateProfile` | Empty, whitespace-only, boundary lengths (200/100/500 chars), past dates, invalid date strings |

`actions-validation.test.ts` mirrors the server action guards as pure functions — no Supabase mock needed.

## What's NOT tested

### Needs Playwright + auth setup
- Event interest toggle (going/interested/remove)
- Friend request flow (search → send → accept → calendar shows activity)
- Invite link flow (generate → visit → auto-accept friendship)
- FOF allowlist toggle + FOF calendar display
- Create event form (happy path + server error display)
- Auth redirect: unauthenticated `/` → `/auth/login?next=/`
- Avatar upload

### Needs DB seeding or mocking
- `getFofEventIds` logic in `discover/page.tsx` — the two-part FOF graph traversal is complex and untested at the integration level
- Supabase RLS — not tested at all; must be verified manually via dashboard or migration tests

### Won't test
- Next.js routing/middleware — framework-owned behavior
- Supabase auth (Google OAuth, email/password) — third-party

## Running tests
```
npm test              # unit tests (no server needed)
npm run test:watch    # unit tests, watch mode
npm run test:e2e      # Playwright e2e (starts dev server automatically)
npm run test:e2e:ui   # Playwright with visual UI
npm run seed          # re-seed test users + events (idempotent, refreshes dates)
```

## E2E tests (`tests/e2e/`)

Playwright, Chromium only. Dev server auto-started by config (`reuseExistingServer: true`).

### Test users (password: `Playwright!Test1`)
| User  | Email                           | Role in graph |
|-------|---------------------------------|---------------|
| alice | test_alice@eventplanner.test    | Primary (logged-in user for all tests) |
| bob   | test_bob@eventplanner.test      | Alice's accepted friend; FOF-enables Carol |
| carol | test_carol@eventplanner.test    | Bob's friend → Alice's FOF |
| dave  | test_dave@eventplanner.test     | Alice's friend; no FOF entries |
| eve   | test_eve@eventplanner.test      | No connection to Alice |
| frank | test_frank@eventplanner.test    | Pending request to Alice |

### Seed idempotency
`npm run seed` refreshes event dates (keeps them in current month). Safe to re-run.
Events expire over time — re-run seed if e2e tests start failing with "element not found".

### Auth flow
`auth.setup.ts` runs first, signs in alice/bob/frank via fresh browser contexts, saves
`tests/e2e/.auth/*.json`. All e2e specs load alice's session via `storageState`.

### What's covered
| File | Tests |
|------|-------|
| `auth.spec.ts` | Unauthed redirects, login page renders, bad credentials error |
| `discover.spec.ts` | Page loads, nav visible, event cards, borough filter, interest toggle, create-event form + validation |
| `friends.spec.ts` | Tabs, friend list (Bob/Dave not Carol/Eve/Frank), pending request, activity calendar, email search, friend profile, non-friend 404 |
| `fof.spec.ts` | Carol visible via Bob, Bob shown as mutual, Eve/Dave excluded, detail panel |

## Bugs fixed during this pass
- `createUserEvent`: added server-side title/venue/date validation (bypassing frontend `required` was trivial)
- `updateProfile`: added 100-char name and 500-char bio length caps
- `friends/[id]/page.tsx`: removed unnecessary `email` field from profile select
