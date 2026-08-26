# Concepts

Mental models for how the pieces work. `stack.md` has the *what*; this file has the *why*.

---

## npm

**What it is:** two things bundled together — a public package registry (npmjs.com) and a CLI that installs and runs those packages.

**`package.json` is the recipe.** It lists which packages the project depends on and pins their versions. `npm install` reads it and produces `node_modules/` (giant, gitignored, regeneratable).

**What `npm run mobile` actually does** (this repo is now Expo, not Next.js):

1. Reads the `scripts` block in `package.json`. `"mobile": "npm --prefix mobile start"` runs the Expo dev server in `mobile/`.
2. Expo/Metro resolves the local binaries in `mobile/node_modules/.bin/` (not your global PATH — this is why different projects can pin different tool versions without conflict).
3. Executes it in the project directory with your env inherited (plus `.env.local`).

Same pattern for `npm run build`, `npm run test`, `npm run seed`, etc. — all just aliases defined in `package.json`.

**Common commands:**
- `npm install` / `npm i` — install everything in `package.json`
- `npm i <pkg>` — add a new dependency
- `npm i --save-dev <pkg>` — add a dev-only dependency
- `npm uninstall <pkg>` — remove
- `npm outdated` — see what's behind current

**Related tools:** `pnpm` and `yarn` are alternate package managers reading the same `package.json`. You're on standard npm; no reason to switch.

---

## Environment variables

Three places env vars live, three different runtime contexts:

| Where set | Read at runtime by |
|---|---|
| `.env.local` (gitignored) | Local `npm run mobile` / Expo dev |
| Vercel → Preview scope | Any deploy from a non-main branch/PR |
| Vercel → Production scope | Any deploy from `main` |

**The critical property:** the same code reads `process.env.SOMETHING` in all three contexts. What changes is *which value* gets injected. That's how one codebase can talk to dev Supabase locally and prod Supabase in production without any branching logic.

**`NEXT_PUBLIC_` prefix:** vars with this prefix are embedded in the browser bundle at build time. Everything else is server-only. Never prefix a secret (service role keys, API tokens) with `NEXT_PUBLIC_`.

**Env var changes need a redeploy.** Editing a value in Vercel doesn't affect existing deploys — you either redeploy or push a new commit.

---

## Migrations

**What a migration file is:** a `.sql` file at `supabase/migrations/<timestamp>_name.sql` containing raw SQL — usually `alter table`, `create table`, `create policy`, etc.

**The timestamp prefix is critical.** Supabase applies migrations in timestamp order. `20260605172211_foo.sql` runs after `20260530013554_bar.sql`.

**How Supabase tracks what's been applied:** every project has a hidden table `supabase_migrations.schema_migrations`. One row per applied migration:

```
version         | name
20260530012043  | remote_schema
20260530013554  | cleanup_schema_divergences
20260605172211  | restore_events_source_external_id_unique
```

This is the source of truth for "what's been applied to this project."

**What `supabase db push` does:**

1. Reads your local `supabase/migrations/` directory.
2. Queries the linked project's `schema_migrations` table.
3. Diffs them — finds anything local but not yet remote.
4. Applies those migrations in timestamp order.
5. Records each in `schema_migrations`.

Idempotent — running `db push` with no new migrations is a no-op.

**The linked-project state.** The CLI is always connected to exactly one Supabase project at a time, stored in `supabase/.temp/project-ref`. To check:

```
cat supabase/.temp/project-ref
```

To switch:
```
supabase link --project-ref <ref>
```

`db push` and every other `supabase` command operate on whatever is linked.

**Standard flow (dev-first):**

```
Write migration
  → supabase link --project-ref ikake…   # link to dev
  → supabase db push                     # apply to dev
  → smoke test in the app
  → supabase link --project-ref pctw…    # link to prod
  → supabase db push                     # apply to prod
  → git commit + push migration file
```

Skipping the dev step is the main footgun. Postgres will error out on bad SQL either way, but destructive migrations (drop column, rename, tighten constraint) can subtly break data with no error — dev is where you catch that safely.

**Additive vs destructive ordering when shipping code + migration together:**

- **Additive** (add column, add table): apply migration first, then deploy code that uses it. Otherwise queries fail during the gap.
- **Destructive** (remove column, tighten constraint): deploy code that stops using it first, then apply migration. Otherwise queries reference something that's gone.

---

## Deployment (Vercel)

**Wiring:** Vercel watches your GitHub repo via a webhook. Every push triggers a build.

**Branch → environment rule (hardcoded):**

```
If pushed branch == Production Branch (main)  → Production deploy
Else                                           → Preview deploy
```

Every non-main branch/PR gets its own unique preview URL. Production uses Production-scope env vars; previews use Preview-scope.

**Cron jobs** (defined in `vercel.json`) only fire automatically on **Production**. Previews don't run scheduled crons — you have to manually invoke them via HTTP with the `CRON_SECRET` header.

---

## Common footguns

- **Env var changes require redeploy.** Vercel does not hot-reload env vars into existing deployments.
- **Diagnostic logs leak.** `console.log`ing an env var prefix + length is fine for debugging, but the log payload is stored in Vercel's log retention. Revert diagnostic code before shipping long-term.
- **Long-running functions.** Vercel functions cap at 300s. Anything doing serial network calls in a loop is a candidate to blow past this — profile before you assume it's fast enough.
- **ON CONFLICT requires a matching unique constraint.** A partial unique index (`WHERE ...`) doesn't satisfy `ON CONFLICT (col)`. You need a full unique constraint on exactly those columns.
- **Two Supabase projects, two auth settings.** "Confirm email" is toggled per-project. Dev and prod can differ; your UI code should handle both branches.
- **Public token in Mapbox = fine for server use here.** The `pk.`/`sk.` distinction is about *capabilities* (read-only vs write), not *network exposure*. For geocoding, `pk.` is standard.

---

## Where to look for more

- Repo: `docs/stack.md` — reference (facts, commands, env-var scoping table)
- Repo: `CLAUDE.md` — project conventions and code preferences
- External:
  - [npm CLI docs](https://docs.npmjs.com/cli/v10/commands)
  - [Supabase local development & CLI](https://supabase.com/docs/guides/local-development)
  - [Expo docs](https://docs.expo.dev/) · [Expo Router](https://docs.expo.dev/router/introduction/)
  - [Vercel platform docs](https://vercel.com/docs)
