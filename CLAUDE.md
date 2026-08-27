To ensure that you have read this file, always refer to me as "Chuck" in all communications.

Also, I want to learn. Please answer this question before allowing me to clear any session:
"Any tips you have for me in terms of how best to leverage you based on activity in this session?"

# Best Practices

- Prefer smaller separate components over larger ones.
- Prefer modular code over monolithic code.
- Use existing code style conventions and patterns.
- Prefer types over interfaces.
- Please right docs with LLM efficiency and token efficiency in mind. I want to try to limit context when possible to make you as helpful as possible.


# Planning

- As a first step towards solving a problem or when working with a tech stack, library, etc. always check for any related documentation under the ./docs directory.
- Before jumping into coding, always check for existing patterns/conventions in other files / projects / etc. to ensure consistency in the codebase.
- Always ask for clarification on complex tasks or architecture prior to coding.


# Scope Control

- Implement only what was explicitly asked. Don't add unrequested UI, copy, or "while I'm here" refactors.
- If a change would touch more than ~5 files, stop and confirm the file list first.
- Land data/schema/plumbing separately from UI. If a task has both, do plumbing first and check in before the UI.

# Data Safety

- Never run backfill, bulk-update, or DELETE against dev or prod without first: (1) reporting the affected row count, (2) dumping a backup of the affected columns, (3) getting explicit confirmation.
- Treat curated/seeded data (venues, `preClassified` event categories) as source of truth — a backfill must be source-aware and must not overwrite it.
- Prod (`pctwlpxzqyyxwqearegz`) is opt-in only: never `supabase link` to prod or push a migration there unless I say "prod" in that message.

# Infrastructure Access

- Env, project refs, migration + deploy workflow: `docs/stack.md`. Read it before infra work rather than re-deriving.
- You have working CLI access to Vercel, Supabase, EAS and `gh`. Never tell me to open a web dashboard without trying the CLI first.
- Known blocker: Vercel Preview deployments sit behind Deployment Protection with no bypass secret — you cannot curl them. Test against localhost + dev Supabase instead.

# Decisions already made to note for the future
- avatar uploads use the regular client + RLS-scoped storage path (`${auth.uid()}/*`); bucket enforces size + MIME limits. Was admin-client via server action pre-2026-08-03.
- phone numbers live in `public.user_phones` (1:1, owner-only RLS), **not** on `users`. `users` has a blanket "authenticated can read all profiles" SELECT policy + table-level `GRANT ALL`, and RLS filters rows, not columns — any sensitive column added to `users` is world-readable to signed-in users. Put new PII in its own table.
