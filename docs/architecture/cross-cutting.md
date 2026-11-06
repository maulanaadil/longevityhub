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

`service-kit` provides `authenticate()`, `requireRoles(...)`, `hasAnyRole`, `canAccessHub`, `assertHubAccess` and `hubScope`. Each member-service route names one guard from `src/shared/http.ts`; the `notifications` routes have none and accept any signed-in user:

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

- **Transactional outbox**: a domain write and its `outbox` row commit in the same DB transaction (`enqueueEvent`). The publisher runs after commit, and `POST /internal/jobs/outbox-sweep` republishes rows still unpublished. Only identity-service has an outbox today.
- **Transport** (`EVENT_TRANSPORT`): `log` (local default), `http` (POST to the URLs in `EVENT_HTTP_SUBSCRIBERS`) or `pubsub`. Consumers receive events at `POST /internal/events`.
- **Delivery**: at least once. Consumers record `event.id` in `processed_events` (PK) in the same transaction as their side effects, so duplicates do nothing.
- **Planned** with Pub/Sub: one topic per producer, a push subscription per consumer filtered on `attributes.type`, ordering by `occurredAt` and `aggregateVersion`, 5 retries then a `<topic>-dlq` dead-letter topic with an alert.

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

Only the identity events and `audit.recorded.v1` are defined in `@repo/contracts` and published. The rest is the planned catalog for when modules need to react to each other across services.

| Event                                                                                                                       | Producer   | Consumers                                                | Payload (key fields)                                                      |
| --------------------------------------------------------------------------------------------------------------------------- | ---------- | -------------------------------------------------------- | ------------------------------------------------------------------------- |
| `user.registered.v1` **(built)**                                                                                            | identity   | reporting                                                | userId, phone hash                                                        |
| `user.invited.v1` / `user.activated.v1`                                                                                     | identity   | reporting                                                | userId, roles (staff)                                                     |
| `hub.created.v1` / `hub.updated.v1`                                                                                         | identity   | membership, community, task, reporting                   | hubId, code, timezone, status                                             |
| `role.assigned.v1` / `role.revoked.v1`                                                                                      | identity   | program (coach roster), task, reporting                  | userId, role, hubId, effectiveFrom/To                                     |
| `member.verified.v1` _(planned, not implemented)_                                                                           | member     | screening, membership, passport, notification, reporting | memberId, memberNumber, hubId, userId                                     |
| `registration.*`, `member.reverification_required.v1`, `member.profile_updated.v1`, `consent.*`, `duplicate.*`, `profile.*` | member     | —                                                        | **removed** in the simplified Phase 1                                     |
| `screening.decided.v1`                                                                                                      | screening  | membership, passport, program, notification, reporting   | memberId, screeningId, version, status, hasRestrictions, referralRequired |
| `referral.created.v1`                                                                                                       | screening  | notification, reporting                                  | memberId, referralId                                                      |
| `invoice.issued.v1`                                                                                                         | membership | notification, reporting                                  | invoiceId, memberId, amount, dueDate                                      |
| `payment.submitted.v1`                                                                                                      | membership | notification (Finance queue), reporting                  | paymentId, invoiceId                                                      |
| `payment.verified.v1`                                                                                                       | membership | notification, reporting                                  | paymentId, invoiceId, result (APPROVED/REJECTED)                          |
| `membership.activated.v1`                                                                                                   | membership | passport, program, community, notification, reporting    | memberId, periodId, hubId, startDate, endDate                             |
| `membership.suspended.v1` / `expired.v1`                                                                                    | membership | passport, program, community, notification, reporting    | memberId, periodId, reason                                                |
| `passport.issued.v1`                                                                                                        | passport   | program, notification, reporting                         | memberId, passportId                                                      |
| `passport.readiness_confirmed.v1`                                                                                           | passport   | program, reporting                                       | memberId, passportId                                                      |
| `passport.entry_submitted.v1`                                                                                               | passport   | notification (coach), reporting                          | memberId, entryId, entryDate, late                                        |
| `compliance.snapshot_updated.v1`                                                                                            | passport   | reporting                                                | memberId, period, ruleVersion, E, C, O, V                                 |
| `program.enrolled.v1` / `started.v1` / `paused.v1` / `completed.v1`                                                         | program    | notification, reporting                                  | memberId, enrollmentId, status                                            |
| `task.evidence_submitted.v1`                                                                                                | program    | notification (coach), reporting                          | taskId, memberId                                                          |
| `review.completed.v1`                                                                                                       | program    | notification, reporting                                  | reviewId, memberId, week                                                  |
| `community.event_published.v1`                                                                                              | community  | notification, reporting                                  | eventId, hubId, startsAt                                                  |
| `community.registered.v1` / `cancelled.v1`                                                                                  | community  | notification, reporting                                  | eventId, memberId                                                         |
| `community.attendance_recorded.v1`                                                                                          | community  | reporting                                                | eventId, memberId, status (H/A)                                           |
| `audit.recorded.v1`                                                                                                         | **all**    | reporting                                                | see §4                                                                    |

**As built:** identity-service publishes the `user.*`, `hub.*`, `role.*` and `audit.recorded.v1` events; nothing consumes them yet. member-service has no outbox and publishes and consumes no events. Its modules share one database, so a screening decision or a payment verification changes the next module's state in the same transaction instead of through an event.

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
- member-service writes `log_audit` through `recordAudit()` in `src/shared/data.ts`, in the same transaction as the change, without an event. The service-local table is the source of truth; a cross-service audit view in reporting-service is **planned**.
- Audit payloads are the **only events allowed to carry field-level diffs**. Clinical fields are recorded as `"[clinical]"` placeholders with only the `screeningId`/`version` reference. The full clinical history stays in screening-service's append-only tables.
- `log_audit` tables are append-only by convention: no code updates or deletes them. Revoking `UPDATE`/`DELETE` from the service DB user is **planned**. Required fields (X-R03): user, time, object, before/after, reason, source.
- These actions **must** be audited: login/MFA changes, role/hub changes, registration verify/reject, Member ID issue, every screening decision/referral/restriction, invoice issue/void, payment verify/reject, membership status changes, passport issue, entry revisions after submit, plan version changes, review decisions, attendance edits, exports, and document downloads of clinical/identity files.

## 5. Observability

- **Logs**: pino JSON with a Cloud Logging `severity`, plus `requestId`, route, status and latency. PII is **redacted** by default (`REDACT_PATHS` in `service-kit`). `x-request-id` and `traceparent` are propagated from the gateway to the services.
- **Traces** (**planned**): OpenTelemetry SDK with HTTP and pg instrumentation exporting to Cloud Trace. Not installed yet.
- **Metrics/alerts** (**planned**, Cloud Monitoring): 5xx rate > 2 % (5 min), p95 latency > 1.5 s, DLQ depth > 0, outbox lag > 5 min, Cloud SQL CPU > 80 %, failed login spikes, budget alerts.
- **Health**: `GET /healthz` (liveness, no dependencies) and `GET /readyz` (DB ping, used by Cloud Run startup probe).

## 6. Security & privacy

- **Data residency**: everything runs in `asia-southeast2` (Jakarta), as UU PDP No. 27/2022 requires.
- **Clinical data isolation**: the first screening (`skrining_awal`) lives in `member_db`, readable only through the `screening` module's `DOKTER` routes and the member's own summary. Moving clinical data into its own database (screening-service) is **planned** with the full clinical flow.
- **PII**: NIK, DOB, address and emergency contacts live only in member-service; phone and email live in identity-service. NIK is stored as plain text with a partial unique index. Encrypting it with `service-kit`'s `createFieldCipher` (AES-GCM) plus a `createLookupHasher` HMAC for duplicate lookup is **planned**; identity already uses both for TOTP secrets.
- **Documents**: private bucket, objects keyed `{service}/{hubId}/{ownerId}/{objectId}` (`tanpa-hub` when there is no hub). Upload is a signed PUT valid for 10 min, confirmed by a second call that checks the stored object. Download is a signed GET valid for 5 min, issued only after an authorization check. Allowed content types are restricted, with a 10 MB cap (5 MB for community session images).
- **Secrets**: Secret Manager, mounted as env vars at deploy. No secrets in the repo or images.
- **Transport**: HTTPS only. Every service sets Hono `secureHeaders()`; no CORS is configured because the dashboard calls the gateway from the server.
- **Rate limiting** (gateway): fixed windows in memory per instance (MVP, no Redis): per IP on `/v1/auth/sign-up` (per hour) and `/v1/auth/sign-in` (per minute), and per user on every other `/v1` route. Cloud Armor can be added later.
- **Least privilege**: each service has its own DB user that owns only its database. Per-service runtime service accounts and bucket prefix conditions are **planned** with the GCP environments.
- **Environments**: Dev/Staging uses **synthetic data only** (PO report requirement).

## 7. Language & naming convention

LongevityHub is used in Indonesia. **Content and data are in Bahasa Indonesia; code and logs are in English.**

| Layer                                                                       | Language                                             | Example                                                                               |
| --------------------------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------- |
| DB table and column names (domain tables)                                   | **Indonesian**, `snake_case`                         | `profil_member.nama_lengkap`, `kontak_darurat.hubungan`, `dibuat_pada`                |
| Stored enum / status values                                                 | **Indonesian**, `UPPER_SNAKE` (taken from SRS terms) | `MENUNGGU_VERIFIKASI`, `TERVERIFIKASI`, `LAYAK_BERSYARAT`, `AKTIF`, `TIDAK_AKTIF`     |
| Master/reference data and templates                                         | **Indonesian**                                       | consent text, orientation material, referral source labels, notification templates    |
| User-facing API text (`problem+json` `title`/`detail`, validation messages) | **Indonesian**                                       | `"Nomor telepon tidak valid"`                                                         |
| Infra/technical tables                                                      | English (library-owned or generic)                   | `sessions`, `signing_keys`, `outbox`, `processed_events`, `idempotency_keys`          |
| TypeScript identifiers, files, folders                                      | English                                              | `fullName`, `registrationStatus`, `verifyRegistration()`                              |
| API JSON keys, routes, event names, error `code`                            | English (code contract with the app)                 | `{ "fullName": … }`, `/v1/me/registration`, `member.verified.v1`, `DUPLICATE_PROFILE` |
| Logs, traces, metrics, commit messages                                      | English                                              | `"registration verified"`                                                             |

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
