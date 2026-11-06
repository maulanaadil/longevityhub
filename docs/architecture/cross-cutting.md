# Cross-Cutting Concerns

These rules apply to every service. Most are built once in `packages/service-kit`, `packages/events` and `packages/contracts`, so a service only adds domain code. Where the code does not do something yet, the section says **planned**.

## 1. Identity, authentication & authorization

### 1.1 Token model

- **identity-service** runs an in-house auth module (ADR-001: scrypt, `jose` EdDSA, `otpauth`). Login returns a short-lived **access JWT** (15 min, EdDSA) and a rotating **refresh token** (30 days, stored hashed, revocable).
- Every service verifies the JWT **locally** against identity-service's JWKS (`/.well-known/jwks.json`, cached 10 min, refreshed on unknown `kid`). No per-request call to identity.
- Mobile stores tokens in `expo-secure-store`.

JWT claims:

```json
{
  "sub": "user_uuid",
  "roles": ["HEALTH_COACH"],
  "hubIds": ["hub_uuid_1"],
  "memberId": "member_uuid | null",
  "mfa": true,
  "tv": 3,
  "iat": 0,
  "exp": 0,
  "iss": "https://identity.longevityhub.internal",
  "aud": "longevityhub-api"
}
```

- If `roles`/`hubIds` change, identity-service bumps the user's `tokenVersion` (claim `tv`). The next refresh issues new claims. Access tokens expire within 15 min.
- **Staff roles require MFA** (TOTP). `authenticate()` rejects a staff token with `mfa: false` unless the route opts in with `allowMfaPending`; the gateway allows only `/v1/auth/mfa/*`, `/v1/users/me` and `/v1/me` for such tokens.

### 1.2 Roles (SRS A2)

Role codes are stored as data, so they use the SRS names.

| Role             | SRS name             | Authority / limits                                                                                      | Scope                   |
| ---------------- | -------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------- |
| `SUPER_ADMIN_IT` | Super Admin IT       | Accounts and technical operations. **Cannot read clinical data automatically**                          | All hubs (technical)    |
| `HUB_LEAD`       | Hub/Program Lead     | Oversight, exceptions, PIC redistribution, terminations, reports within mandate                         | Assigned hubs           |
| `ADMIN_CRM`      | Admin CRM            | Profile, readiness, membership, schedule, attendance, tasks, hub reports. **No clinical decisions**     | Assigned hubs           |
| `DOKTER`         | Dokter/Clinical Lead | Screening/status, restrictions, medical review, referral decisions within competence                    | Assigned hubs           |
| `HEALTH_COACH`   | Health Coach         | Assigned members, targets, reviews, program process validation. **No money verification, no screening** | Assigned hubs + members |
| `FINANCE`        | Finance              | Packages/prices, invoices, payments, allocation, refunds. **Cannot read detailed daily health records** | Assigned hubs           |
| `MEMBER`         | Member               | Own data, daily records, schedule confirmation, community sign-up, payment proof, correction requests   | Own `memberId` only     |

A user may hold several roles (e.g. `DOKTER` + `HUB_LEAD`). Holding one account does **not** grant every permission automatically (SRS B2).

`FINANCE` exists in `@repo/contracts` but no route grants it yet: Hub Admins (`ADMIN_CRM`, `HUB_LEAD`, `SUPER_ADMIN_IT`) verify payment proofs in the Phase 1 build.

### 1.3 Permission matrix (MVP target)

This matrix is the SRS target; §1.4 lists what the routes enforce today. `R` = read, `W` = write, `—` = no access. Every staff access is limited to the caller's hubs. `MEMBER` access is limited to their own record. The SRS requires that the URL, API or file of another member/hub is **rejected**; hiding menus is not enough (X-R01).

| Resource                                             | SUPER_ADMIN_IT | HUB_LEAD       | ADMIN_CRM   | DOKTER              | HEALTH_COACH | FINANCE      | MEMBER                       |
| ---------------------------------------------------- | -------------- | -------------- | ----------- | ------------------- | ------------ | ------------ | ---------------------------- |
| Accounts, hubs, role assignment                      | W              | R              | R           | —                   | —            | —            | —                            |
| Own registration (onboarding)                        | —              | —              | —           | —                   | —            | —            | W (own, once)                |
| Profile (after verification)                         | R (technical)  | R              | W           | R                   | R            | R (identity) | R (own) + correction request |
| Registration review (request fixes, approve, reject) | —              | W              | W           | —                   | —            | —            | —                            |
| Duplicate resolution / merge                         | —              | **W**          | flag only   | —                   | —            | —            | —                            |
| Screening decision (H/K/M)                           | —              | R (summary)    | R (summary) | **W**               | R (summary)  | —            | R (safe summary)             |
| Referrals / restrictions                             | —              | R              | R           | **W**               | R            | —            | R (own, safe)                |
| Packages / prices                                    | —              | R              | R           | —                   | —            | **W**        | R                            |
| Membership period / status                           | —              | W (exceptions) | W           | R                   | R            | R            | R (own)                      |
| Invoice / payment verification                       | —              | R              | R           | —                   | —            | **W**        | submit proof (own)           |
| Passport baseline / targets                          | —              | R              | W           | W (clinical)        | W            | —            | R (own)                      |
| Consent / readiness                                  | —              | R              | W           | W                   | W            | —            | W (own consent)              |
| Daily entries                                        | —              | R              | R           | R                   | R + review   | —            | W (own)                      |
| Program plan / tasks                                 | —              | W (exceptions) | W           | R + clinical limits | **W**        | —            | R (own)                      |
| Evidence / weekly review                             | —              | R              | R           | R                   | **W**        | —            | W evidence (own)             |
| Community events / attendance                        | —              | R              | W           | R                   | W            | —            | W own registration           |
| Follow-up tasks (tindak lanjut)                      | —              | W              | W           | W (own)             | W (own)      | W (own)      | —                            |
| Dashboards / Member 360°                             | —              | R              | R           | R                   | R            | R (finance)  | —                            |
| Audit log                                            | R (technical)  | R (hub)        | —           | —                   | —            | —            | —                            |
| Export                                               | —              | W (hub)        | W (hub)     | —                   | —            | W (finance)  | own Passport print/export    |

### 1.4 Guards as built

`service-kit` provides `authenticate()`, `requireRoles(...)`, `hasAnyRole`, `canAccessHub`, `assertHubAccess` and `hubScope`. Each member-service route names one guard from `src/shared/http.ts`. notification-service routes have none and accept any signed-in user, scoped to their own rows:

```ts
export const hubAdmins = requireRoles(
  "ADMIN_CRM",
  "HUB_LEAD",
  "SUPER_ADMIN_IT",
);

export const decideRoute = createRoute({
  method: "post",
  path: "/v1/screenings/{screeningId}/decision",
  middleware: [doctors],
  // request and response schemas from @repo/contracts
});
```

| Guard           | Roles                                                               | Used by                                                            |
| --------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `memberOnly`    | `MEMBER`                                                            | every `/v1/me/*` route                                             |
| `hubAdmins`     | `ADMIN_CRM`, `HUB_LEAD`, `SUPER_ADMIN_IT`                           | verification, invoices, membership staff reads, program scheduling |
| `schedulers`    | `hubAdmins` + `HEALTH_COACH`                                        | schedules, community sessions                                      |
| `doctors`       | `DOKTER`                                                            | screening queue and decision, program build                        |
| `baselineStaff` | `HEALTH_COACH`, `DOKTER`                                            | baseline read and edit                                             |
| `coaches`       | `HEALTH_COACH`                                                      | baseline validation                                                |
| `programStaff`  | `DOKTER`, `HEALTH_COACH`, `ADMIN_CRM`, `HUB_LEAD`, `SUPER_ADMIN_IT` | program list and detail                                            |
| `packageAdmins` | `SUPER_ADMIN_IT`                                                    | package create, edit, delete                                       |

Hub scope is checked in the service layer: list queries filter by `hubScope(principal)` (all hubs for `SUPER_ADMIN_IT`), and single-record reads and writes call `assertSameHub` (`src/shared/data.ts`), which answers `404` outside the caller's hubs. `/v1/me/*` routes find the profile from the token's user ID, never from a path parameter.

### 1.5 Service-to-service auth

- `/internal/*` routes use `requireInternal`. In `google` mode the caller sends a Google-signed **ID token** and `service-kit` checks its `email` claim against an allowlist; in `dev` mode (refused when `NODE_ENV=production`) an `x-internal-caller` header is enough. `createInternalClient` attaches the right credential.
- The gateway forwards the user's token as `x-user-authorization` (and as `Authorization` until Cloud Run IAM takes that header). The target service verifies the JWT again, so user context is never trusted blindly.
- **Planned** with the GCP environments: Cloud Run IAM (`roles/run.invoker` only for named service accounts), Pub/Sub push and Cloud Scheduler with OIDC tokens.

## 2. Communication

### 2.1 Sync (request/response)

- Mobile and dashboard → **gateway** → service: REST/JSON under `/v1`.
- Gateway → service: a prefix proxy (`ROUTES` in `apps/gateway/src/app.ts`) that forwards the request with `fetch`. `/v1/auth`, `/v1/users`, `/v1/hubs` and `/v1/sessions` go to identity-service; the member-service prefixes are listed one by one, and an unknown prefix returns `404`. The only composed endpoint is `GET /v1/me`.
- Service → service: member-service reads identity-service over `/internal/hubs` (synced into `hub_ref` at startup and on an unknown hub), `/internal/staff` and `/internal/users/*`.

### 2.2 Async (events)

- **Transactional outbox**: a domain write and its `outbox` row commit in the same DB transaction (`enqueueEvent`). The publisher runs after commit, and `POST /internal/jobs/outbox-sweep` republishes rows still unpublished. identity-service and member-service have one; member-service uses it only for `notification.requested.v1`.
- **Transport** (`EVENT_TRANSPORT`): `log` (local default), `http` (POST to the URLs in `EVENT_HTTP_SUBSCRIBERS`) or `pubsub`. Consumers receive events at `POST /internal/events`.
- **Delivery**: at least once. Consumers record `event.id` in `processed_events` (PK) in the same transaction as their side effects, so duplicates do nothing.
- **Rejected events**: a push body that is not an event, an invalid payload, or a `source` not listed in `EventProducers` (`@repo/contracts`) answers `422 { "result": "rejected" }` and is logged at error level without payload values. Pub/Sub retries it into the subscription's dead-letter topic, where it can be inspected and replayed. The local `http` transport has no dead-letter topic, so it logs and drops a `422` instead of blocking the outbox. Other failures (database down) return `5xx` and are retried. `EventProducers` is defence in depth; in GCP, publish permission on each topic is the real control.
- **Pruning**: `POST /internal/jobs/events-prune` (daily) deletes published `outbox` rows and `processed_events` older than 30 days, well past Pub/Sub's 7-day retention. Unpublished rows are never deleted.
- **Planned** with Pub/Sub: one topic per producer (`identity-service-events`, `member-service-events`, from `topicFor`), a push subscription per consumer filtered on `attributes.type`, ordering by `occurredAt` and `aggregateVersion`, 5 retries then a `<topic>-dlq` dead-letter topic with an alert.

### 2.3 Event envelope

```ts
// packages/contracts/src/events.ts
export const EventEnvelope = z.object({
  id: z.uuid(), // uuidv7
  type: z.string(), // "user.registered.v1"
  source: z.string(), // "identity-service"
  occurredAt: z.iso.datetime({ offset: true }),
  aggregateId: z.string(),
  aggregateVersion: z.number().int(),
  hubId: z.uuid().nullable(),
  actor: z.object({ userId: z.uuid().nullable(), role: z.string().nullable() }),
  traceparent: z.string().optional(),
  data: z.unknown(), // validated against the per-type schema
});
```

Rules: event names are past tense and end with a `.vN` version suffix. Payloads carry **IDs and statuses only, never PII or clinical notes**. Breaking changes require a new version, and the old one is published in parallel until all consumers have moved.

### 2.4 Event catalog

Events only cross a service boundary. Modules inside member-service share one database and call each other's service functions in the same transaction, so they never publish events to each other ([ADR-002](./README.md#adr-002-two-services-notification-is-the-only-planned-split)).

| Event                                                                       | Producer | Consumers                     | Payload (key fields)                                         |
| --------------------------------------------------------------------------- | -------- | ----------------------------- | ------------------------------------------------------------ |
| `user.registered.v1` **(built)**                                            | identity | —                             | userId, phone hash                                           |
| `user.invited.v1` / `user.activated.v1` / `user.deactivated.v1` **(built)** | identity | —                             | userId, roles (staff)                                        |
| `hub.created.v1` / `hub.updated.v1` **(built)**                             | identity | — (member-service pulls hubs) | hubId, code, timezone, status                                |
| `role.assigned.v1` / `role.revoked.v1` **(built)**                          | identity | —                             | userId, role, hubId                                          |
| `audit.recorded.v1` **(built)**                                             | identity | —                             | see §4                                                       |
| `notification.requested.v1` **(built)**                                     | member   | notification-service          | userIds, hubId, type, title, body (lock-screen safe), target |

**As built:** identity-service publishes the `user.*`, `hub.*`, `role.*` and `audit.recorded.v1` events; nothing consumes them yet. member-service publishes only `notification.requested.v1`, which [notification-service](./services/notification-service.md) consumes; member-service consumes nothing. Add a new event only when a new service needs it.

## 3. API conventions

- **Base paths**: public `/v1/...` through the gateway. Service-only paths are `/internal/...` (events, jobs, sync reads).
- **IDs**: UUIDv7. **Member number** (`memberNumber`) is the business ID shown to humans.
- **Pagination**: cursor-based, `?cursor=&limit=` (max 100) → `{ items, nextCursor }` (`Page` in `@repo/contracts`).
- **Filtering**: `?hubId=&status=&q=`. Sorting: `?sort=-createdAt`.
- **Idempotency**: both clients send `Idempotency-Key: <uuid>` on every write. `service-kit`'s `idempotency()` stores `(key, userId, route) → response` for 24 h and replays it. Only identity-service mounts it today; member-service makes its writes safe to repeat instead: a second verify of a verified profile or of a paid invoice returns the current state, and unique indexes stop duplicates.
- **Concurrency** (**planned**): `service-kit` has `requireIfMatch`, `assertVersion` and `setEtag` for `If-Match` → `412`, and identity tables carry `versi`, but no route uses them yet. member-service serialises the writes that must not race with row locks and advisory locks (Member ID and invoice numbers).
- **Errors**: RFC 9457 `application/problem+json`:

```json
{
  "type": "https://errors.longevityhub.id/membership-payment-not-verified",
  "title": "Payment not verified",
  "status": 409,
  "code": "MEMBERSHIP_PAYMENT_NOT_VERIFIED",
  "detail": "Invoice INV-2026-00012 has no verified payment.",
  "traceId": "…"
}
```

- **Time**: store `timestamptz` in UTC and display it in the **hub's timezone** (`zona_waktu` on the hub: WIB `Asia/Jakarta`, WITA `Asia/Makassar`, WIT `Asia/Jayapura`; SRS B2). Business dates such as activity dates are `date` values local to the hub. "Late" is evaluated in that timezone. `NULL`, zero, `N/A` and "unknown" are stored as **different states** (SRS B2).
- **OpenAPI**: each service serves `/openapi.json` and `/docs` when enabled (off in production by default). The gateway merges them at `/v1/openapi.json` and `/v1/docs`.

## 4. Audit

- identity-service calls `service-kit`'s `audit(tx, ctx, { action, entity, entityId, hubId, before, after, reason })`. In the **same transaction** it writes (1) a row in the service's own `log_audit` table and (2) an `audit.recorded.v1` outbox row.
- member-service writes `log_audit` through `recordAudit()` in `src/shared/data.ts`, in the same transaction as the change, without an event. The service-local table is the source of truth; an audit view in the member-service `reporting` module is **planned**.
- Audit payloads are the **only events allowed to carry field-level diffs**. Clinical fields are recorded as `"[clinical]"` placeholders with only the `screeningId`/`version` reference. The full clinical history stays in the `screening` module's append-only tables.
- `log_audit` tables are append-only by convention: no code updates or deletes them. Revoking `UPDATE`/`DELETE` from the service DB user is **planned**. Required fields (X-R03): user, time, object, before/after, reason, source.
- These actions **must** be audited: login/MFA changes, role/hub changes, registration verify/reject, Member ID issue, every screening decision/referral/restriction, invoice issue/void, payment verify/reject, membership status changes, passport issue, entry revisions after submit, plan version changes, review decisions, attendance edits, exports, and document downloads of clinical/identity files.

## 5. Observability

- **Logs**: pino JSON with a Cloud Logging `severity`, plus `requestId`, route, status and latency. PII is **redacted** by default (`REDACT_PATHS` in `service-kit`). `x-request-id` and `traceparent` are propagated from the gateway to the services.
- **Traces** (**planned**): OpenTelemetry SDK with HTTP and pg instrumentation exporting to Cloud Trace. Not installed yet.
- **Metrics/alerts** (**planned**, Cloud Monitoring): 5xx rate > 2 % (5 min), p95 latency > 1.5 s, DLQ depth > 0, outbox lag > 5 min, Cloud SQL CPU > 80 %, failed login spikes, budget alerts.
- **Health**: `GET /healthz` (liveness, no dependencies) and `GET /readyz` (DB ping, used by Cloud Run startup probe).

## 6. Security & privacy

- **Data residency**: everything runs in `asia-southeast2` (Jakarta), as UU PDP No. 27/2022 requires.
- **Clinical data isolation**: the first screening (`skrining_awal`) lives in `member_db`, readable only through the `screening` module's `DOKTER` routes and the member's own summary. Clinical data stays in `member_db` with the full clinical flow too (ADR-002). What isolates it instead: `DOKTER`-only routes, application-level encryption of the decision rationale and exam answers (**planned**, `createFieldCipher`), `[clinical]` placeholders in audit rows, and no clinical detail in notifications, logs or exports.
- **PII**: NIK, DOB, address and emergency contacts live only in member-service; phone and email live in identity-service. NIK is stored as plain text with a partial unique index. Encrypting it with `service-kit`'s `createFieldCipher` (AES-GCM) plus a `createLookupHasher` HMAC for duplicate lookup is **planned**; identity already uses both for TOTP secrets.
- **Documents**: private bucket, objects keyed `{service}/{hubId}/{ownerId}/{objectId}` (`tanpa-hub` when there is no hub). Upload is a signed PUT valid for 10 min, confirmed by a second call that checks the stored object. Download is a signed GET valid for 5 min, issued only after an authorization check. Allowed content types are restricted, with a 10 MB cap (5 MB for community session images).
- **Secrets**: Secret Manager, mounted as env vars at deploy. No secrets in the repo or images.
- **Transport**: HTTPS only. Every service sets Hono `secureHeaders()`; no CORS is configured because the dashboard calls the gateway from the server.
- **Rate limiting** (gateway): fixed windows in memory per instance (MVP, no Redis): per IP on `/v1/auth/sign-up` (per hour) and `/v1/auth/sign-in` (per minute), and per user on every other `/v1` route. Cloud Armor can be added later.
- **Least privilege**: each service has its own DB user that owns only its database. Per-service runtime service accounts and bucket prefix conditions are **planned** with the GCP environments.
- **Environments**: Dev/Staging uses **synthetic data only** (PO report requirement).

## 7. Language & naming convention

LongevityHub is used in Indonesia. **Content and data are in Bahasa Indonesia; code and logs are in English.**

| Layer                                                                       | Language                                             | Example                                                                                      |
| --------------------------------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| DB table and column names (domain tables)                                   | **Indonesian**, `snake_case`                         | `profil_member.nama_lengkap`, `kontak_darurat.hubungan`, `dibuat_pada`                       |
| Stored enum / status values                                                 | **Indonesian**, `UPPER_SNAKE` (taken from SRS terms) | `MENUNGGU_VERIFIKASI`, `TERVERIFIKASI`, `LAYAK_BERSYARAT`, `AKTIF`, `TIDAK_AKTIF`            |
| Master/reference data and templates                                         | **Indonesian**                                       | consent text, orientation material, referral source labels, notification templates           |
| User-facing API text (`problem+json` `title`/`detail`, validation messages) | **Indonesian**                                       | `"Nomor telepon tidak valid"`                                                                |
| Infra/technical tables                                                      | English (library-owned or generic)                   | `sessions`, `signing_keys`, `outbox`, `processed_events`, `idempotency_keys`                 |
| TypeScript identifiers, files, folders                                      | English                                              | `fullName`, `registrationStatus`, `verifyRegistration()`                                     |
| API JSON keys, routes, event names, error `code`                            | English (code contract with the app)                 | `{ "fullName": … }`, `/v1/me/registration`, `notification.requested.v1`, `DUPLICATE_PROFILE` |
| Logs, traces, metrics, commit messages                                      | English                                              | `"registration verified"`                                                                    |

How it works with Drizzle: the TypeScript property is English and the column is Indonesian, so code reads in English while the database stays in Indonesian.

```ts
export const memberProfile = pgTable("profil_member", {
  id: uuid("id").primaryKey(),
  memberNumber: text("nomor_member").unique(),
  fullName: text("nama_lengkap").notNull(),
  status: registrationStatusEnum("status").notNull(), // 'MENUNGGU_VERIFIKASI' | 'TERVERIFIKASI' | 'DITOLAK'
  createdAt: timestamp("dibuat_pada", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
```

Rules:

- Every domain term gets one entry in [glossary.md](./glossary.md) (EN code name ↔ ID DB name ↔ SRS term). Add the entry in the same PR that adds the column.
- Standard columns: identity tables use `service-kit`'s `baseColumns()` (`id`, `dibuat_pada`, `diperbarui_pada`, `dibuat_oleh`, `diperbarui_oleh`, `versi`). member-service tables use `id()` and `timestamps()` from its `db/schema.ts` (`id`, `dibuat_pada`, `diperbarui_pada`).
- Enum values are never translated in code. The app shows them through a label map (`TERVERIFIKASI` → "Terverifikasi").
- Raw SQL (migrations, reports) uses the Indonesian names, and the glossary is the reference.
