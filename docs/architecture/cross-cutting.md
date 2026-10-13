# Cross-Cutting Concerns

These rules apply to every service. Most are built once in `packages/service-kit`, `packages/events` and `packages/contracts`, so a service only adds domain code.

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
  "iat": 0,
  "exp": 0,
  "iss": "https://identity.longevityhub.internal",
  "aud": "longevityhub-api"
}
```

- If `roles`/`hubIds` change, identity-service bumps the user's `tokenVersion`. The next refresh issues new claims. Access tokens expire within 15 min.
- **Staff roles require MFA** (TOTP). If a staff token has `mfa: false`, it can only call `/auth/*` and MFA enrollment.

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

### 1.3 Permission matrix (MVP)

`R` = read, `W` = write, `—` = no access. Every staff access is limited to the caller's hubs. `MEMBER` access is limited to their own record. The SRS requires that the URL, API or file of another member/hub is **rejected**; hiding menus is not enough (X-R01).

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

`service-kit` provides the guards:

```ts
app.openapi(
  route,
  requireRole("DOKTER"),
  requireHub((c) => c.req.valid("json").hubId),
  handler,
);
app.openapi(
  route,
  requireSelfOrStaff((c) => c.req.param("memberId")),
  handler,
);
```

Repositories also take a `scope` (`{ hubIds, memberId }`) and add it to `WHERE` clauses. This is a second layer of protection in case a route guard is missed.

### 1.4 Service-to-service auth

- All services except the gateway use **Cloud Run IAM** (`roles/run.invoker` granted only to specific service accounts). The `allUsers` invoker is never granted.
- Callers attach a Google-signed **ID token** (audience = target URL) through `service-kit`'s `internalClient()`.
- The gateway forwards the user's `Authorization` header as `X-User-Authorization`. The target service verifies it again, so user context is never trusted blindly.
- Pub/Sub push and Cloud Scheduler call `/internal/*` with OIDC tokens from dedicated service accounts. `service-kit` checks the token's `email` claim against an allowlist.

## 2. Communication

### 2.1 Sync (request/response)

- Mobile → **gateway** → service: REST/JSON under `/v1`.
- Gateway → service: **Hono RPC** typed client (`hc<AppType>`) generated from each service's exported `AppType`.
- Service → service sync calls are allowed **only for reads that must be fresh** (e.g. passport-service checks membership is active before issuing). Default timeout is 3 s with one retry on GET. A chain of sync calls must not go more than 1 hop deep.

### 2.2 Async (events)

- **Transactional outbox**: a domain write and its `outbox` row commit in the same DB transaction. A publisher loop (inside the service and triggered after commit, with a Cloud Scheduler sweep every minute as backup) publishes to Pub/Sub and marks the row `published_at`.
- **Topology**: one topic per producing service (`member-events`, `screening-events`, …). Each consumer has its own **push subscription** with a filter on `attributes.type`, pushing to `POST /internal/events`.
- **Delivery**: at least once. Consumers record `event.id` in `processed_events` (PK) in the same transaction as their side effects, so duplicates do nothing.
- **Ordering**: not guaranteed. Consumers use `occurredAt` and an `aggregateVersion` to ignore stale updates in projections.
- **Failures**: 5 retries with exponential backoff, then a dead-letter topic `<topic>-dlq`, with an alert on DLQ depth > 0.

### 2.3 Event envelope

```ts
// packages/contracts/src/events/envelope.ts
export const EventEnvelope = z.object({
  id: z.uuid(), // uuidv7
  type: z.string(), // "member.verified.v1"
  source: z.string(), // "member-service"
  occurredAt: z.iso.datetime(),
  aggregateId: z.uuid(),
  aggregateVersion: z.number().int(),
  hubId: z.uuid().nullable(),
  actor: z.object({ userId: z.uuid().nullable(), role: z.string().nullable() }),
  traceparent: z.string().optional(),
  data: z.unknown(), // validated against the per-type schema
});
```

Rules: event names are past tense and end with a `.vN` version suffix. Payloads carry **IDs and statuses only, never PII or clinical notes**. Breaking changes require a new version, and the old one is published in parallel until all consumers have moved.

### 2.4 Event catalog

| Event                                                                                                                       | Producer   | Consumers                                                | Payload (key fields)                                                      |
| --------------------------------------------------------------------------------------------------------------------------- | ---------- | -------------------------------------------------------- | ------------------------------------------------------------------------- |
| `user.registered.v1`                                                                                                        | identity   | reporting                                                | userId, phone hash                                                        |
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

**Phase 1:** member-service publishes and consumes **no events** (no outbox, not even `audit.recorded.v1`). The member events above were removed from `@repo/contracts`, and identity-service no longer consumes them (`EVENT_TRANSPORT=log` locally). The first screening lives in member-service and is not published as `screening.decided.v1` yet. Member events come back with an outbox when a Phase 2 service needs them.

## 3. API conventions

- **Base paths**: public `/v1/...` through the gateway. Service-only paths are `/internal/...` (events, jobs, sync reads).
- **IDs**: UUIDv7. **Member number** (`memberNumber`) is the business ID shown to humans.
- **Pagination**: cursor-based, `?cursor=&limit=` (max 100) → `{ items, nextCursor }`.
- **Filtering**: `?hubId=&status=&q=`. Sorting: `?sort=-createdAt`.
- **Idempotency**: every non-safe mobile request (`POST`, plus `PUT` submits) **must** send `Idempotency-Key: <uuid>`. `service-kit` stores `(key, userId, route) → response` for 24 h. A replay returns the stored response.
- **Concurrency**: mutable aggregates have a `version` column. Updates send `If-Match: "<version>"` and get `412` on conflict (PO report W7: "concurrent update").
- **Errors**: RFC 9457 `application/problem+json`:

```json
{
  "type": "https://errors.longevityhub.id/membership/payment-not-verified",
  "title": "Payment not verified",
  "status": 409,
  "code": "MEMBERSHIP_PAYMENT_NOT_VERIFIED",
  "detail": "Invoice INV-2026-00012 has no verified payment.",
  "traceId": "…"
}
```

- **Time**: store `timestamptz` in UTC and display it in the **hub's timezone** (`zona_waktu` on the hub: WIB `Asia/Jakarta`, WITA `Asia/Makassar`, WIT `Asia/Jayapura`; SRS B2). Business dates such as activity dates are `date` values local to the hub. "Late" is evaluated in that timezone. `NULL`, zero, `N/A` and "unknown" are stored as **different states** (SRS B2).
- **OpenAPI**: each service serves `/openapi.json` (internal). The gateway combines the public docs at `/v1/docs` (dev/staging only).

## 4. Audit

- `service-kit` exposes `audit(tx, { action, entity, entityId, before, after, reason, source })`. In the **same transaction** it writes (1) a row in the service's own append-only `log_audit` table, and (2) an `audit.recorded.v1` outbox row. The service-local table is the source of truth, so audit works from Phase 1 before reporting-service exists. reporting-service later merges all of them into one cross-service view (backfilled from each service's `log_audit`).
- Audit payloads are the **only events allowed to carry field-level diffs**. Clinical fields are recorded as `"[clinical]"` placeholders with only the `screeningId`/`version` reference. The full clinical history stays in screening-service's append-only tables.
- `log_audit` tables are append-only: the service DB user has `INSERT`/`SELECT` only on them (no `UPDATE`/`DELETE`). Required fields (X-R03): user, time, object, before/after, reason, source.
- These actions **must** be audited: login/MFA changes, role/hub changes, registration verify/reject, Member ID issue, every screening decision/referral/restriction, invoice issue/void, payment verify/reject, membership status changes, passport issue, entry revisions after submit, plan version changes, review decisions, attendance edits, exports, and document downloads of clinical/identity files.

## 5. Observability

- **Logs**: pino JSON with `severity`, `message`, `logging.googleapis.com/trace`, `requestId`, `userId`, `hubId`, `route`, `status`, `latencyMs`. PII is **redacted** by default (redact paths in `service-kit`).
- **Traces**: OpenTelemetry SDK with auto-instrumentation for HTTP and pg, exporting to Cloud Trace. `traceparent` is propagated through Pub/Sub attributes.
- **Metrics/alerts** (Cloud Monitoring): 5xx rate > 2 % (5 min), p95 latency > 1.5 s, DLQ depth > 0, outbox lag > 5 min, Cloud SQL CPU > 80 %, failed login spikes, budget alerts.
- **Health**: `GET /healthz` (liveness, no dependencies) and `GET /readyz` (DB ping, used by Cloud Run startup probe).

## 6. Security & privacy

- **Data residency**: everything runs in `asia-southeast2` (Jakarta), as UU PDP No. 27/2022 requires.
- **Clinical data isolation**: clinical notes, exam results and referral letters live **only** in screening-service's DB and bucket prefix. Other services see `clinicalStatus` + `hasRestrictions` + `restrictionCodes`, never notes.
- **PII**: NIK, DOB, phone, address and emergency contacts live only in member-service. NIK is stored encrypted (application-level AES-GCM, key in Secret Manager) plus a separate HMAC for duplicate lookup.
- **Documents**: private bucket with uniform bucket-level access, objects keyed `{service}/{hubId}/{memberId}/{uuid}`. Upload is a signed PUT valid for 10 min. Download is a signed GET valid for 5 min, issued only after an authorization check. Allowed content types are restricted, with a 10 MB cap.
- **Secrets**: Secret Manager, mounted as env vars at deploy. No secrets in the repo or images.
- **Transport**: HTTPS only. The gateway sets strict CORS (none needed for native) and security headers.
- **Rate limiting** (gateway): per-IP and per-user token bucket, in memory per instance (MVP, no Redis). Stricter limits on `/v1/auth/*`. Cloud Armor can be added later.
- **Least privilege**: each service has its own runtime service account, DB user (owner of its own DB only), and bucket prefix condition.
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
- Standard columns on every domain table: `id`, `dibuat_pada`, `diperbarui_pada`, `dibuat_oleh`, `diperbarui_oleh`, `versi` (optimistic lock).
- Enum values are never translated in code. The app shows them through a label map (`TERVERIFIKASI` → "Terverifikasi").
- Raw SQL (migrations, reports) uses the Indonesian names, and the glossary is the reference.
