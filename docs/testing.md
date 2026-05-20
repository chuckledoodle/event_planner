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
npm test           # unit tests, one-shot
npm run test:watch # unit tests, watch mode
```

## Adding Playwright (next step)
1. `npx playwright install chromium`
2. Create `playwright.config.ts` with `baseURL: 'http://localhost:3000'`
3. Seed two test users in Supabase and store credentials in `.env.test`
4. Write an `auth.setup.ts` that signs in and saves `storageState`
5. Priority test flows: auth redirect, discover loads, interest toggle, friend request

## Bugs fixed during this pass
- `createUserEvent`: added server-side title/venue/date validation (bypassing frontend `required` was trivial)
- `updateProfile`: added 100-char name and 500-char bio length caps
- `friends/[id]/page.tsx`: removed unnecessary `email` field from profile select
