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
- UI: reusable primitives in `@repo/ui` (`/web` for the dashboard, `/native` for mobile); app-only pieces in `apps/mobile/src/components` and `apps/dashboard/src/components`; formatting and labels in each app's `src/lib`.
- Dashboard sizing: rem tokens from `@theme` (`text-md`, `max-w-drawer`, `size-4.5`), never `[16px]` arbitrary values; ESLint fails the build on px.
- A new package or service only when no existing workspace fits. A new dependency at the version another workspace already pins.

## Module layout

A **module** is one backend OpenAPI tag (`registration`, `verification`, `screening`, `schedules`, `invoices`, …) and keeps that name in every tier, so a feature lives in the same-named folder everywhere. Keep modules **deep**: apply the **deletion test** to every function you add, and inline anything that only forwards a call.

Services (`services/member-service/src`, `services/identity-service/src`):

- `app.ts` only builds the app: `createService`, authentication, event routes, then one `<module>Controller(app, deps, …)` per module. Controllers mount on that single app so its validation hook turns zod failures into problem+json; a sub-app would bypass it. Register a path's `app.use` middleware before the routes it guards.
- `modules/<module>/routes.ts` holds one `createRoute` per endpoint: path, tag, role guard, request and response schemas from `@repo/contracts`. When a route's `middleware` needs runtime deps (JWT verifier, idempotency store), export a function of `Guards` that returns the routes, as identity `hubs/routes.ts` does.
- `modules/<module>/controller.ts` wires each route to a handler that reads `c.req.valid(...)`, calls the service and picks the status code. Plain `/internal/*` routes live in the controller of the module that owns the resource.
- `modules/<module>/service.ts` holds the business rules, transactions, locks and audit entries; it takes `deps` and plain values, never the Hono context.
- `modules/<module>/schema.ts` holds the Drizzle tables and enums the module owns. Import other modules' tables directly; keep enums in the owning module so schema imports stay acyclic. `db/schema.ts` keeps shared columns and the service-kit/events table re-exports (`audit_log`, `outbox`, …) that drizzle-kit must see.
- `shared/` holds what several modules use: member-service views and lookups (`data.ts`); param schemas, role guards and `ctx` (`http.ts`); in identity-service, `createGuards(deps)` and `IdentityAppDeps`.

Mobile app (`apps/mobile/src`):

- `config/http.ts` is the only HTTP seam: the axios instance, bearer token, `Idempotency-Key` on writes, one shared refresh on `401`, problem+json → `ApiError`. Options: `anonymous` for public endpoints, `accessToken` to call with a token before it is stored.
- `services/<service>/v1/<module>.ts` holds one function per endpoint, typed from `@repo/contracts`. Everything else calls `api.<service>.v1.<module>.<action>()` from `@/services`, e.g. `api.member.v1.screening.decide(id, body)`.
- `hooks/<module>/use-*.ts` holds React Query hooks, cache updates and multi-call flows such as uploads. Mutations call the service function inline in `useMutation`.
- `test/` runs on vitest with `@` mapped to `src`; test `config/http.ts` through a fake axios adapter.

Dashboard (`apps/dashboard/src`), server components and server actions only:

- `config/http.ts` is the only HTTP seam: `http.get/post/put/patch/delete` over `fetch` with the staff token from the `lh_at` cookie, `Idempotency-Key` on writes, the browser's `x-forwarded-for`, problem+json → `ApiError`, and a redirect to `/login` on a missing token or `401`. `anonymous` calls public endpoints. Token refresh stays in `proxy.ts`, which runs before any page renders.
- `services/<service>/v1/<module>.ts` mirrors the mobile services with the same module and action names; call `api.<service>.v1.<module>.<action>()` from `@/services`.
- `hooks/<module>/use-*.ts` wraps React Query for client components. The `queryFn` is a server action, not `api.*`, because `config/http.ts` reads the `lh_at` cookie and only runs on the server.

## TypeScript

- Take request, response and query types from `@repo/contracts`. When a schema has no `export type`, add `export type X = z.infer<typeof X>` beside it.
- Model variants as discriminated unions and narrow on the discriminant; use `satisfies` to check a value and narrowing to drop `null`. An `as` cast or `!` belongs only right after a runtime check that proves it.
- Treat external data as `unknown` until a zod schema parses it at the boundary.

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

For motion and UI polish use Emil Kowalski's skills (`emil-design-eng`,
`animate`, `animate-expo`, `review-animations`, `break-ui`), installed
from `emilkowalski/skills` and pinned in `skills-lock.json`;
`design-review` still decides design-system compliance.
