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

## Branches, commits and pull requests

- `main` is **production**. Agents never push to it, merge into it or open PRs against it; promoting `dev` to `main` is done by Adil (@maulanaadil, head of project) only.
- `dev` is **staging**: start every branch from `origin/dev` and open every PR into `dev`.
- Branch name: `<type>/<short-kebab-description>` with the commit types below (`feat/payment-reminders`, `fix/invoice-overdue-flag`, `chore/agent-monorepo-rules`).
- Open the PR with `gh pr create --base dev --assignee maulanaadil`, a Conventional Commits title and a body with summary, test plan and `Closes #<issue>` when there is one.

Follow [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/) for every commit message and pull-request title.

- Format: `<type>(<scope>): <description>`, then a blank line, an optional body, a blank line and optional footers.
- `type` is one of `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.
- `scope` is the domain area or workspace touched, lowercase: e.g. `registration`, `screening`, `payments`, `membership`, `schedules`, `onboarding`, `identity`, `gateway`, `dashboard`, `mobile`, `contracts`, `agents`. Omit it when the change has no single area.
- `description`: imperative, lowercase, no trailing period, at most 72 characters for the whole header (`add invoices`, not `Added invoices.`).
- Body: explain what and why, wrapped at 72 characters; reference the SOP step or requirement ID when there is one (e.g. `SOP Registrasi langkah 9`, `M2-R01`).
- Breaking changes: add `!` after the type/scope (`feat(contracts)!: …`) and a `BREAKING CHANGE: <what changed>` footer.
- Footers such as `Co-Authored-By:` go after the body, separated by a blank line.
- One logical change per commit; do not mix a feature with unrelated refactors.

## Monorepo reuse

Extend the workspace that already owns a concern before writing new code; one meaning lives in one place.

- DTOs, enums, error codes, events and their Indonesian labels: `@repo/contracts` (shared by services, app and dashboard).
- HTTP app factory, auth and role guards, problem+json errors, DB helpers, audit log, business-day time, phone and crypto helpers: `@repo/service-kit`.
- Uploads and signed URLs: `@repo/storage`. Outbox and event delivery: `@repo/events`.
- UI: `apps/mobile/src/components` and `apps/dashboard/src/components/ui.tsx`; formatting and labels in each app's `src/lib`.
- A new package or service only when no existing workspace fits. A new dependency at the version another workspace already pins.

## Conventions

- Data and user-facing text in Bahasa Indonesia; code, API keys, event names and logs in English (`docs/architecture/cross-cutting.md` §7). Add every new table/column/status to `docs/architecture/glossary.md`.
- Schema change → `bun run db:generate` and commit the migration.
- Run the apps as local bun processes (`bun run dev`, or the Conductor run scripts in `.conductor/settings.toml`); Docker only provides infrastructure (`docker compose up -d postgres gcs`). Do not build or run service containers for local work: the `Dockerfile` is for deployment.
- Before finishing: `bun run lint && bun run check-types && bun run test`.

## Agent skills

### Issue tracker

GitHub Issues on `maulanaadil/longevityhub` via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: the glossary in `docs/architecture/glossary.md`, ADRs in `docs/architecture/README.md` and `docs/adr/`. See `docs/agents/domain.md`.

## Repository skills

Project skills live under `.agents/skills`; `skills/` and `.claude/skills/` are
compatibility links to the same canonical files. This is a standalone-owner
repository: use `solo-delivery` for end-to-end coordination and do not assume a
team directory, parallel team capacity, Notion, or Tezy/TrustCoTech assets.

Use `longevityhub-demo` when preparing or running the local product demo, and
`verify-longevityhub` to prove a change works in the running stack. Use
`figma-designer` before any Figma MCP write and `landing-page-design` for
marketing pages; the app and dashboard keep their own component systems. Keep
durable decisions in repository Markdown and tracked work in GitHub Issues.
