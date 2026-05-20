# Testing

## Stack
- **Unit**: Vitest (`npm test`) — pure functions, no DB, ~100ms
- **E2E**: Playwright, Chromium (`npm run test:e2e`) — real Supabase, dev server auto-started

## Unit tests (`tests/`)

| File | Covers | Key edge cases |
|------|--------|----------------|
| `nyc-events.test.ts` | `stripHtml` | Tags, HTML entities (&amp; &nbsp; &ldquo; etc), numeric entities, whitespace collapse |
| `ticketmaster-events.test.ts` | `zipToBorough`, `bestImage` | All 9 borough prefixes, unknown/undefined ZIP; 16_9 preference, fallback flag, missing width |
| `calendar-utils.test.ts` | `toLocalKey`, `formatTime` | Midnight/noon edge, minute padding, AM/PM boundary |
| `actions-validation.test.ts` | Input validation rules from `createUserEvent` + `updateProfile` | Empty, whitespace-only, boundary lengths (200/100/500 chars), past dates, invalid date strings |

`actions-validation.test.ts` mirrors the server action guards as pure functions — no Supabase mock needed.

## What's NOT tested

- **Invite link flow** — generate → visit → auto-accept friendship; token is never revoked (acceptable for MVP)
- **FOF allowlist toggle UI** — the toggle in the Friends tab that grants/revokes FOF visibility; covered at DB level by seed but not via UI clicks
- **Accept/decline friend request** — pending request UI buttons exist and render (tested), but the accept/decline actions aren't exercised end-to-end
- **Avatar upload** — requires file input interaction; skip for now
- **`getFofEventIds` in discover/page.tsx** — the two-part FOF graph traversal used on the Discover page (not the FOF page) is untested at integration level
- **Supabase RLS** — not tested programmatically; verify manually via dashboard
- **Google OAuth** — third-party, not testable in CI

## Running tests
```
npm test              # unit tests (no server needed)
npm run test:watch    # unit tests, watch mode
npm run test:e2e      # Playwright e2e (starts dev server automatically)
npm run test:e2e:ui   # Playwright with visual UI
npm run seed          # create/refresh test users + events (idempotent)
npm run teardown      # delete all test data from Supabase (run before production)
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

### Seed / teardown
- `npm run seed` is idempotent — safe to re-run. Refreshes event dates so events stay in the current calendar month.
- Re-run seed if e2e tests start failing with "element not found" (events have drifted into past months).
- `npm run teardown` deletes all 6 test users (cascades to friendships, interests, allowlist) and all 6 test events. **Run this before going to production** — test data currently lives in the dev Supabase instance.

### Test data isolation
Test users and events share the same Supabase project as the dev app. This means:
- Test events (e.g. "Eve's Private Rooftop") appear on the Discover page for any logged-in user
- Test accounts are findable via the Friends email search

**Long-term fix**: create a dedicated Supabase project for testing, add its URL/keys to `.env.test`, and point the seed/teardown scripts there. The app code reads from `NEXT_PUBLIC_SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` — those just need to point at the test project during CI.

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
