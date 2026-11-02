# LongevityHub — Architecture Blueprint

> Status: **Draft v0.2** · 11 Oct 2026 · Sources: _8-Week CRM Development Roadmap & Cloud Cost Breakdown_ (PO report, 9 Oct 2026) and **SRS/FSD/PRD Sistem CRM ILCH v2.0** (ILCH-CRM-SPEC-002, 6 Oct 2026). v0.2 aligns roles, statuses and the registration flow with the SRS. Delivery is split into phases: see [roadmap](../roadmap/README.md).

## 1. Context

LongevityHub (Indonesia Longevity Community Hub) is a CRM and operations platform. It follows a person from first interest to the end of a 12-week health program:

```
01 Non-Member (sign up) → 02 Calon Member/Registrasi (fill in, Admin review) → 03 Screening Klinis → 04 Member/Membership
→ 05 Paspor & Kesiapan Program → 06 Program 12 Minggu → 07 Evaluasi & Penutupan
```

SRS modules in MVP scope:

| ID  | Module                 | MVP focus                                                     |
| --- | ---------------------- | ------------------------------------------------------------- |
| M1  | Pengisian Paspor Sehat | Baseline, daily draft/submit, review summary, versioned edits |
| M2  | Membership & Iuran     | Single profile, registration, package/period, manual dues     |
| M3  | Kepatuhan Pengisian    | Completeness, timeliness, review backlog, per-member summary  |
| M4  | Komunitas Mingguan     | Calendar, sign-up, capacity, attendance, participation        |
| M5  | Kepatuhan Program Hub  | Enrollment, plan/tasks, evidence, review, compliance basis    |

**MVP window:** 12 Oct – 4 Dec 2026 (8 weeks). The goal is an internally testable MVP, not a public release.

### Decisions that differ from the PO report

| PO report                        | Blueprint                                                                                                                                      | Reason                                                                                                                                                                                                         |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Next.js Web Admin + React Native | **One Expo React Native app, role-based**                                                                                                      | Single client (Expo, iOS/Android). Staff roles get their own navigation                                                                                                                                        |
| One Node.js REST API             | **10 domain services + 1 gateway** (TypeScript), built in phases                                                                               | Each separate status has a clear owner; services can be scaled and deployed independently                                                                                                                      |
| Prisma                           | **Drizzle ORM**                                                                                                                                | No codegen or engine, smaller images, faster Cloud Run cold start, SQL-first                                                                                                                                   |
| No queue                         | **Google Pub/Sub + transactional outbox**                                                                                                      | Microservices need async integration. Managed and inside the free tier at MVP volume                                                                                                                           |
| —                                | **Bahasa Indonesia for data and content, English for code and logs**                                                                           | Users and operators are Indonesian. DB tables/columns, enum values and user-facing text are Indonesian; see [cross-cutting §7](./cross-cutting.md#7-language--naming-convention) and [glossary](./glossary.md) |
| SRS M2.4 intake by Admin         | **Member self-service registration**: public sign-up in the app → Calon Member fills in and submits → Admin CRM reviews → Member Terverifikasi | Members register themselves. The Admin keeps control through the review (contact check, duplicates, teach-back) before a Member ID is issued                                                                   |

## 2. Architecture principles

1. **One status, one owner.** The SRS says registration, membership, program and clinical status are four separate states. Each one is owned by exactly one service and changes only there.
2. **Database per service.** Each service gets its own database and DB user, all on one Cloud SQL instance per environment to stay within budget. No cross-database joins. Services refer to each other's data by ID only (`memberId`, `userId`, `hubId`).
3. **Events carry facts, not PII.** Integration events hold IDs and status values. Other services fetch details over authenticated sync calls when they really need them.
4. **Local projections over synchronous chains.** If a gate depends on another service's state (e.g. membership needs clinical status), the service keeps a small projection fed by events.
5. **Gateway is the only public surface.** All other services need a Cloud Run IAM-authenticated caller.
6. **Hub-scoped by default.** Every read and write checks the caller's `hubIds` and role from the JWT. Members can only see their own `memberId`.
7. **Audit everything that matters.** Clinical decisions, payment verification, status changes and data edits each emit an audit record. Records are stored append-only in reporting-service.
8. **The system is a CRM, not a diagnosis engine.** Only Doctor or Clinical Lead can set Hijau/Kuning/Merah. No score ever changes clinical status.

## 3. System context

```mermaid
flowchart TB
  subgraph Client
    APP["Expo React Native app<br/>(Member · Doctor · Coach · Finance · Hub Admin · Super Admin)"]
  end

  subgraph GCP["Google Cloud — asia-southeast2"]
    GW["gateway (public BFF)"]
    subgraph Services["Internal Cloud Run services (IAM-only)"]
      ID[identity-service]
      MEM[member-service]
      SCR[screening-service]
      MSHIP[membership-service]
      PASS[passport-service]
      PROG[program-service]
      COMM[community-service]
      NOTIF[notification-service]
      REP[reporting-service]
    end
    PS[(Pub/Sub)]
    SQL[(Cloud SQL Postgres<br/>1 DB per service)]
    GCS[(Cloud Storage<br/>private bucket)]
    SCH[Cloud Scheduler]
    SM[Secret Manager]
  end

  EXPO[Expo Push Service]

  APP -->|HTTPS + JWT| GW
  GW --> ID & MEM & SCR & MSHIP & PASS & PROG & COMM & NOTIF & REP
  Services -->|outbox → publish| PS
  PS -->|push subscription| Services
  Services --> SQL
  Services -.signed URLs.-> GCS
  APP -.upload/download via signed URL.-> GCS
  SCH -->|OIDC HTTP| PASS & PROG & COMM & NOTIF & REP
  NOTIF --> EXPO --> APP
```

## 4. Tech stack (ADR-lite)

| Concern         | Choice                                                                                                                                                                         | Rationale                                                                                                                                                                                                                                                           |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Language        | TypeScript everywhere (TS 7, Node 24 runtime, bun as package manager)                                                                                                          | One language across mobile, contracts and services                                                                                                                                                                                                                  |
| HTTP framework  | **Hono** + `@hono/zod-openapi`                                                                                                                                                 | Small and quick to cold-start. Web-standard. OpenAPI generated from Zod. **Hono RPC** typed clients for gateway → service calls                                                                                                                                     |
| Validation      | **Zod 4** in `@repo/contracts`                                                                                                                                                 | One source of truth for DTOs, events and enums, shared with the mobile app                                                                                                                                                                                          |
| Database        | PostgreSQL 16 on Cloud SQL, **Drizzle ORM + drizzle-kit** migrations                                                                                                           | Type-safe, SQL-first (compliance aggregation), no binary engine                                                                                                                                                                                                     |
| Auth            | **In-house auth module** in identity-service: scrypt passwords, EdDSA access JWT + JWKS (`jose`), rotating refresh tokens with reuse detection, TOTP MFA for staff (`otpauth`) | Self-hosted, so data stays in Indonesia (UU PDP). Stateless JWT verification in each service. **ADR-001**: Better Auth was dropped because phone sign-up without OTP, custom claims and token-version revocation needed workarounds; revisit when OTP (P1) is added |
| Async messaging | **Google Pub/Sub** push subscriptions + transactional outbox                                                                                                                   | Managed, no Redis/Kafka to run, at-least-once delivery with idempotent consumers                                                                                                                                                                                    |
| Scheduled jobs  | **Cloud Scheduler** → OIDC-authenticated `/internal/jobs/*` endpoints                                                                                                          | Reminders, compliance recompute, weekly summaries                                                                                                                                                                                                                   |
| Files           | Cloud Storage private bucket, V4 signed URLs (`@repo/storage`)                                                                                                                 | PDF control: private bucket, time-limited URLs                                                                                                                                                                                                                      |
| Logs / traces   | pino JSON → Cloud Logging; OpenTelemetry → Cloud Trace                                                                                                                         | Correlated by `traceparent` and `x-request-id`                                                                                                                                                                                                                      |
| Testing         | Vitest, Testcontainers (Postgres), contract tests on events/DTOs                                                                                                               |                                                                                                                                                                                                                                                                     |
| CI/CD           | GitHub Actions → `turbo --affected` → Docker → Artifact Registry → Cloud Run (WIF)                                                                                             | Matches the PO report                                                                                                                                                                                                                                               |
| Mobile          | Expo (latest SDK), Expo Router, TanStack Query, expo-secure-store, expo-notifications, EAS                                                                                     | See [mobile-app.md](./mobile-app.md)                                                                                                                                                                                                                                |
| Conventions     | UUIDv7 IDs, `/v1` URL versioning, RFC 9457 `problem+json`, `Idempotency-Key`, UTC storage                                                                                      | See [cross-cutting.md](./cross-cutting.md)                                                                                                                                                                                                                          |

## 5. Service catalog

| #   | Service                                                    | Owns                                                                                                                                                            | Owned status                                                           | Flow / SRS      | Phase          |
| --- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | --------------- | -------------- |
| 0   | [gateway](./services/gateway.md)                           | No DB. Auth check, routing, rate limit, aggregation (`/me/home`, Member 360°)                                                                                   | —                                                                      | all             | 1 →            |
| 1   | [identity-service](./services/identity-service.md)         | Users, sessions, roles, **hubs** (+ timezone), role assignment with effective dates, MFA, invitations, JWKS                                                     | account status                                                         | X-R01 · A2      | 1              |
| 2   | [member-service](./services/member-service.md)             | Single profile from the onboarding, Admin hub verification, **Member ID**, first screening (skrining awal) by the Doctor in Phase 1                             | **registration** (`MENUNGGU_VERIFIKASI` → `TERVERIFIKASI` / `DITOLAK`) | 01, 02 · M2-R01 | 1              |
| 3   | [screening-service](./services/screening-service.md)       | Screening queue, versioned decisions (Hijau/Kuning/Merah), restrictions, monitoring, referrals                                                                  | **clinical**                                                           | 03              | 2              |
| 4   | [membership-service](./services/membership-service.md)     | Packages, MemberHub, MembershipPeriod, invoices, manual payments, Finance verification                                                                          | **membership**, payment                                                | 04 · M2         | 2              |
| 5   | [passport-service](./services/passport-service.md)         | Passport, AssessmentDomain, baseline, targets, consent/readiness, DailyEntry, compliance (M3)                                                                   | passport, readiness                                                    | 05, 06 · M1, M3 | 3–4            |
| 6   | [program-service](./services/program-service.md)           | Enrollment, PlanVersion, TaskInstance, Evidence, WeeklyReview, evaluation/closure                                                                               | **program**                                                            | 06, 07 · M5     | 4              |
| 7   | [community-service](./services/community-service.md)       | Community events, capacity, registrations, attendance, participation summary                                                                                    | event / attendance                                                     | M4              | 5              |
| 8   | [notification-service](./services/notification-service.md) | Device tokens, in-app inbox, templates, reminders, preferences                                                                                                  | —                                                                      | cross           | 2 (in-app) → 5 |
| 9   | [reporting-service](./services/reporting-service.md)       | Read models (Member 360°, dashboards, action center), **central audit trail**, exports                                                                          | —                                                                      | cross           | 5              |
| 10  | **task-service** (tindak lanjut) — _new in v0.2_           | Follow-up tasks with PIC, due date, priority, status (`TERBUKA`…`DIBATALKAN`), reminders, communication log, dedupe of identical triggers. Fed by domain events | task status                                                            | X-R04 · B1      | 2              |

Cross-cutting specs:

- [glossary.md](./glossary.md): code (EN) ↔ database (ID) ↔ SRS naming

- [cross-cutting.md](./cross-cutting.md): auth, RBAC matrix, communication, events, audit, errors, observability, security
- [golden-path.md](./golden-path.md): end-to-end sequence diagrams
- [infrastructure.md](./infrastructure.md): GCP, environments, CI/CD, local dev, cost changes
- [mobile-app.md](./mobile-app.md): Expo app structure and role-based navigation

## 6. Monorepo layout (target)

```
apps/
  mobile/                    Expo React Native app (role-based)
  gateway/                   public BFF (Hono)
services/
  identity-service/          each service:
  member-service/              src/app.ts                  createService(), auth, mounts each module
  screening-service/           src/modules/<tag>/          one folder per OpenAPI tag:
  membership-service/            routes.ts                   createRoute() contracts and role guards
  passport-service/              controller.ts               handlers: request → service → response
  program-service/               service.ts                  business rules and queries
  community-service/             schema.ts                   Drizzle tables the module owns
  notification-service/        src/shared/                 views, params, guards used by several modules
  reporting-service/           src/db/schema.ts            shared columns and tables (hub_ref, audit_log)
  task-service/                drizzle/                    drizzle-kit SQL migrations
                               Dockerfile, drizzle.config.ts, vitest.config.ts
packages/
  contracts/                 Zod DTOs, event schemas, enums (roles, statuses), error codes
  service-kit/               createService(), auth/JWKS + RBAC/hub guards, errors, logger, health, OpenAPI, internal client
  events/                    outbox table + publisher, Pub/Sub push handler, processed_events idempotency
  storage/                   signed-URL upload/download helpers, object-key conventions
  typescript-config/         (existing) + node and react-native presets
  eslint-config/             (existing) + node and react-native presets
```

The current Next.js scaffolds (`apps/web`, `apps/docs`, `packages/ui`) will be removed when we scaffold.

## 7. Roadmap → service mapping

The backend is delivered in phases ([roadmap](../roadmap/README.md)); Phase 1 = [registration](../roadmap/phase-1-registration.md). The week view below is the PO's parallel plan.

| Week | Dates          | Theme                                | Services in focus                                                                 | Gate                                                                                   |
| ---- | -------------- | ------------------------------------ | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| W1   | 12–16 Oct      | Foundation                           | service-kit, contracts, events, gateway, identity, member (sign-up, registration) | Member sign-up, staff login, review queue, healthcheck on dev, role restriction tested |
| W2   | 19–23 Oct      | Registration & first screening       | member, screening, identity                                                       | Only doctors can save screening; no duplicate IDs; consistent data                     |
| W3   | 26–30 Oct      | Clinical decision, membership & dues | screening, membership                                                             | Doctor sets clinical status; Finance verifies; change history visible                  |
| W4   | 2–6 Nov        | Paspor Sehat & readiness             | passport, membership, notification                                                | Draft ≠ complete; double submit doesn't duplicate                                      |
| W5   | 9–13 Nov       | Program Hub & review                 | program, passport, reporting                                                      | Program prerequisites gate activation; task/review audit can be traced                 |
| W6   | 16–20 Nov      | Passport compliance & community      | passport (M3), community, reporting                                               | Compliance/attendance pass SRS samples; clinical status unaffected by scores           |
| W7   | 23–27 Nov      | E2E integration & hardening          | all; reporting (Member 360°), gateway                                             | No cross-member/hub access; backup made and restore tested                             |
| W8   | 30 Nov – 4 Dec | Internal UAT & follow-up report      | all                                                                               | Security blockers closed; UAT approved for next phase                                  |

## 8. Traceability: definition of done (PO report p.13) → owner

| Definition of done                                                              | Owner(s)                                     | Enforced by                                                         |
| ------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------- |
| Member can sign up and register; no duplicate Member ID                         | member-service                               | DB sequence + unique constraint, duplicate check, idempotent verify |
| Doctor screening and referral handling are traceable                            | screening-service, reporting-service (audit) | Doctor-only write, append-only decision versions, `audit.recorded`  |
| Membership status ≠ program status; invoice not paid without Finance validation | membership-service, program-service          | Separate state machines; `payment.verified` only from FINANCE role  |
| Passport, tasks, compliance and community linked through one Member profile     | passport, program, community → `memberId`    | Shared `memberId` (member-service), Member 360° projection          |
| Mobile/API/bucket access restriction tested; backup + restore tried             | gateway, service-kit, storage, infra         | Hub-scope guard, signed URLs, Cloud SQL PITR drill                  |
| UAT report, SRS gaps, next-phase estimate                                       | team                                         | —                                                                   |

## 9. Open questions (must be confirmed in week 1, per the PO report)

| Area                   | Question                                                                                                                                                                                                     | Blocks                                   |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------- |
| Clinical               | Red-flag list, restriction catalogue, exam format, referral targets, doctor validation                                                                                                                       | screening-service decision schema        |
| Membership             | Packages, activation conditions, dues method, discounts, payment tolerance                                                                                                                                   | membership-service pricing and gates     |
| Passport & Program     | Required fields, review calendar, baseline, consent text, task criteria, E/C/O/V formula                                                                                                                     | passport compliance rules, program tasks |
| Hub operations         | Pilot hubs, staff roles, assignments, number of Workspace accounts                                                                                                                                           | identity-service seed data, RBAC matrix  |
| Tech & privacy         | Domain ownership, data retention, privacy consent, GCP region (assumed asia-southeast2)                                                                                                                      | infra, retention jobs                    |
| Activation policy      | Can a **Kuning** member become active with restrictions? What does **Merah** require?                                                                                                                        | membership activation gate               |
| Member ID format       | Proposed `LH-{HUB}-{YYMM}-{SEQ5}`. Confirm it                                                                                                                                                                | member-service                           |
| Registration (Phase 1) | Identity policy, mandatory fields, consent texts, verification approver, SLA calendar: see [Phase 1 Track 0](../roadmap/phase-1-registration.md#track-0-decisions-needed-from-po--management-due-wed-14-oct) | member-service                           |
