<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": false` in the root `turbo.json` or `turbo.jsonc` to opt out; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->

# LongevityHub engineering rules for agents

These rules apply to every agent (Claude Code, Codex, Cursor, …) working in this repository.

## Code comments

Write code that explains itself through names, types and small functions. **Do not add comments that are not needed.**

- Do **not** write comments that restate what the code does (`// increment counter`, `// return the result`, `// call the API`).
- Do **not** add section banners or dividers (`// ---------- Users ----------`, `// ====`).
- Do **not** leave commented-out code, TODOs without an owner/ticket, change logs ("updated by…", "fixed bug…"), or notes addressed to the reviewer.
- Do **not** add JSDoc that only repeats the function name or parameter types.
- **Do** comment only when the reason is not obvious from the code:
  - a business rule with its SRS/requirement ID (e.g. `M2-R01`, `X-R07`) when the rule is surprising,
  - security, privacy or concurrency invariants (locking, idempotency, why PII is masked),
  - workarounds for library/platform behaviour, with the reason.
- Keep any comment to one or two lines; prefer renaming or extracting a function over explaining code.
- When editing existing code, remove comments made stale by your change; do not add new ones to code you did not change.

## Conventions

- Data and user-facing text in Bahasa Indonesia; code, API keys, event names and logs in English (`docs/architecture/cross-cutting.md` §7). Add every new table/column/status to `docs/architecture/glossary.md`.
- Schema change → `bun run db:generate` and commit the migration.
- Before finishing: `bun run lint && bun run check-types && bun run test`.
