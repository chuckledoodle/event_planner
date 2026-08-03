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


# Decisions already made to note for the future
- avatar uploads use the regular client + RLS-scoped storage path (`${auth.uid()}/*`); bucket enforces size + MIME limits. Was admin-client via server action pre-2026-08-03.