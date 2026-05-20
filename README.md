# Turnout

NYC social event app — discover events, see what your friends and friends-of-friends are attending.

## Status

**Deployed**: https://event-planner-plum-chi.vercel.app
**Branch**: `main` auto-deploys to Vercel on push.

### Before going public

- [ ] Run `npm run teardown` to remove the 6 test users from Supabase

## Stack

- **Frontend/Backend**: Next.js 16 App Router (TypeScript, Tailwind)
- **Database/Auth**: Supabase (Postgres + RLS + Storage)
- **Hosting**: Vercel
- **Event sources**: NYC.gov open data, Ticketmaster API (cron synced daily at 8am)

## Local setup

```bash
npm install
cp .env.local.example .env.local   # fill in Supabase + Ticketmaster keys
npm run dev
```

## Testing

```bash
npm test               # unit tests (Vitest, no server needed)
npm run test:e2e       # Playwright e2e (starts dev server automatically)
npm run seed           # create/refresh test users + events
npm run teardown       # delete all test data from Supabase
```

See `docs/testing.md` for full methodology and test user social graph.

## Environment variables

| Variable | Where to get it |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project settings |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase project settings |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase project settings |
| `TICKETMASTER_API_KEY` | Ticketmaster developer portal |
