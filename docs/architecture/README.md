# LongevityHub — Architecture Blueprint

> Status: **v0.3 (as built)** · 6 Nov 2026 · Sources: _8-Week CRM Development Roadmap & Cloud Cost Breakdown_ (PO report, 9 Oct 2026) and **SRS/FSD/PRD Sistem CRM ILCH v2.0** (ILCH-CRM-SPEC-002, 6 Oct 2026). v0.3 rewrites the blueprint to match the code on `dev`: two services plus a gateway, a Next.js staff dashboard next to the Expo app, and domain modules inside member-service instead of separate services. Designs that are not built yet are marked **planned**. Delivery is split into phases: see [roadmap](../roadmap/README.md).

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

| PO report                        | As built                                                                                                                                                  | Reason                                                                                                                                                                                                         |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Next.js Web Admin + React Native | **Expo React Native app** for members and staff, plus a **Next.js staff dashboard** (`apps/dashboard`)                                                    | Members and field staff work on the phone; Hub Admin work (verification queue, payments, packages, schedules, community) also runs on desktop                                                                  |
| One Node.js REST API             | **gateway + identity-service + member-service** (TypeScript). Domain modules live inside member-service; the v0.2 split into 10 services is **not built** | Each status still has one owner module. Extracting a module into its own service stays possible because modules own their tables and routes                                                                    |
| Prisma                           | **Drizzle ORM**                                                                                                                                           | No codegen or engine, smaller images, faster Cloud Run cold start, SQL-first                                                                                                                                   |
| No queue                         | **Transactional outbox** in identity-service; Pub/Sub transport ready, not deployed                                                                       | identity publishes user, role and hub events. member-service publishes and consumes none: it pulls hubs over an internal call                                                                                  |
| —                                | **Bahasa Indonesia for data and content, English for code and logs**                                                                                      | Users and operators are Indonesian. DB tables/columns, enum values and user-facing text are Indonesian; see [cross-cutting §7](./cross-cutting.md#7-language--naming-convention) and [glossary](./glossary.md) |
| SRS M2.4 intake by Admin         | **Member self-service registration**: public sign-up in the app → Calon Member fills in and submits → Admin CRM reviews → Member Terverifikasi            | Members register themselves. The Admin keeps control through the review (contact check, duplicates, teach-back) before a Member ID is issued                                                                   |

## 2. Architecture principles

1. **One status, one owner.** The SRS says registration, membership, program and clinical status are separate states. Each one is owned by exactly one module and changes only there (see the catalog in §5).
2. **Database per deployable.** identity-service owns `identity_db` and member-service owns `member_db`, each with its own DB user, on one Postgres instance. No cross-database joins: member-service refers to users and hubs by ID (`userId`, `hubId`) and keeps a `hub_ref` copy of hubs.
3. **Modules own their tables.** Inside member-service each module owns the tables and enums in its `schema.ts`. Other modules may read them; status changes go through the owning module's service.
4. **Events carry facts, not PII.** identity-service events hold IDs and status values. Other services fetch details over authenticated internal calls.
5. **Gateway is the only public surface.** Services accept internal callers only (`/internal/*` needs a Google ID token in deployed environments) and user requests that carry a valid JWT.
6. **Hub-scoped by default.** Every staff read and write checks the caller's `hubIds` and roles from the JWT. Members only see their own profile.
7. **Audit what matters.** Clinical decisions, payment verification, status changes and data edits write an append-only `log_audit` row in the same transaction.
8. **The system is a CRM, not a diagnosis engine.** Only a Doctor sets Hijau/Kuning/Merah. No score ever changes clinical status.

## 3. System context

```mermaid
flowchart TB
  subgraph Clients
    APP["Expo React Native app<br/>(Member · Hub Admin · Doctor · Health Coach)"]
    DASH["Next.js dashboard<br/>(Super Admin · Hub Lead · Admin CRM · Health Coach)"]
  end

  subgraph Backend["Backend (Hono, Node 24)"]
    GW["gateway (public BFF)"]
    ID["identity-service<br/>auth · users · hubs"]
    MEM["member-service<br/>13 domain modules"]
  end

  IDDB[(identity_db)]
  MEMDB[(member_db)]
  GCS[(Cloud Storage<br/>private bucket)]
  EXPO[Expo Push Service]

  APP -->|HTTPS + JWT| GW
  DASH -->|server-side fetch + JWT| GW
  GW -->|/v1/auth · users · hubs · sessions| ID
  GW -->|member prefixes| MEM
  MEM -->|/internal/hubs · staff · users| ID
  ID --> IDDB
  MEM --> MEMDB
  MEM -.signed URLs.-> GCS
  APP -.upload/download via signed URL.-> GCS
  MEM -->|push| EXPO --> APP
```

identity-service writes its events to an outbox. With `EVENT_TRANSPORT=pubsub` or `http` they are delivered to `POST /internal/events` of the subscribers; locally the default is `log`. member-service is not a subscriber.

## 4. Tech stack (ADR-lite)

| Concern        | Choice                                                                                                                                                                         | Rationale                                                                                                                                                                                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Language       | TypeScript everywhere (TS 7, Node 24 runtime, Bun as package manager, Turborepo)                                                                                               | One language across mobile, dashboard, contracts and services                                                                                                                                                                                                       |
| HTTP framework | **Hono** + `@hono/zod-openapi`                                                                                                                                                 | Small and quick to cold-start. Web-standard. OpenAPI generated from Zod and served by the gateway at `/v1/docs`                                                                                                                                                     |
| Validation     | **Zod 4** in `@repo/contracts`                                                                                                                                                 | One source of truth for DTOs, events, enums and Indonesian labels, shared with both clients                                                                                                                                                                         |
| Database       | PostgreSQL 16, **Drizzle ORM + drizzle-kit** migrations                                                                                                                        | Type-safe, SQL-first, no binary engine                                                                                                                                                                                                                              |
| Auth           | **In-house auth module** in identity-service: scrypt passwords, EdDSA access JWT + JWKS (`jose`), rotating refresh tokens with reuse detection, TOTP MFA for staff (`otpauth`) | Self-hosted, so data stays in Indonesia (UU PDP). Stateless JWT verification in each service. **ADR-001**: Better Auth was dropped because phone sign-up without OTP, custom claims and token-version revocation needed workarounds; revisit when OTP (P1) is added |
| Events         | Transactional outbox (`@repo/events`) with `log`, `http` and `pubsub` transports; sweep at `/internal/jobs/outbox-sweep`                                                       | At-least-once delivery with idempotent consumers (`processed_events`). Only identity-service publishes today                                                                                                                                                        |
| Files          | Cloud Storage private bucket, V4 signed URLs (`@repo/storage`); `fake-gcs-server` locally                                                                                      | Private bucket, time-limited URLs                                                                                                                                                                                                                                   |
| Push           | Expo push API called by member-service `notifications` (`PUSH_TRANSPORT=expo`, or `log`)                                                                                       | No separate notification service yet                                                                                                                                                                                                                                |
| Logs           | pino JSON with redaction, `x-request-id` and `traceparent` propagated                                                                                                          | OpenTelemetry tracing is **planned**, not installed                                                                                                                                                                                                                 |
| Testing        | Vitest; Testcontainers Postgres for service tests                                                                                                                              |                                                                                                                                                                                                                                                                     |
| CI             | GitHub Actions `verify` (lint, types, migration drift, tests, build) and Docker image builds on push to `dev`/`main`                                                           | Deploy to Cloud Run is **planned**: it waits for the GCP staging project (P1-D11). See [infrastructure.md](./infrastructure.md)                                                                                                                                     |
| Mobile         | Expo SDK 57, Expo Router (native tabs), TanStack Query, axios, Zustand, expo-secure-store, expo-notifications                                                                  | See [mobile-app.md](./mobile-app.md)                                                                                                                                                                                                                                |
| Dashboard      | Next.js 16 App Router, server components and server actions, Tailwind with `@theme` tokens, `@repo/ui/web` primitives                                                          | See [mobile-app.md §5](./mobile-app.md#5-staff-dashboard-appsdashboard)                                                                                                                                                                                             |
| Conventions    | UUIDv7 IDs, `/v1` URL versioning, RFC 9457 `problem+json`, `Idempotency-Key`, UTC storage                                                                                      | See [cross-cutting.md](./cross-cutting.md)                                                                                                                                                                                                                          |

## 5. Service catalog

### Deployables

| Deployable                                         | Owns                                                                                                                                                      | Database      |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| [gateway](./services/gateway.md)                   | No DB. JWT check, prefix routing, rate limits, `GET /v1/me` (identity user + member registration), OpenAPI docs                                           | —             |
| [identity-service](./services/identity-service.md) | Users, sessions, roles, **hubs** (+ timezone), role assignment, MFA, invitations, password reset, JWKS. Modules: `auth`, `hubs`, `users`. Status: account | `identity_db` |
| [member-service](./services/member-service.md)     | Everything about the member after sign-up, in the modules below                                                                                           | `member_db`   |
| `apps/mobile`                                      | Expo app for members and staff, see [mobile-app.md](./mobile-app.md)                                                                                      | —             |
| `apps/dashboard`                                   | Next.js staff dashboard, see [mobile-app.md §5](./mobile-app.md#5-staff-dashboard-appsdashboard)                                                          | —             |

### member-service modules

| Module          | Owns (tables)                                                | Owned status                                                                                             | Design doc                                         | Flow / SRS      |
| --------------- | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | --------------- |
| `registration`  | `profil_member`, `dokumen_pendaftaran`                       | **`status_registrasi`**: `MENUNGGU_VERIFIKASI` → `TERVERIFIKASI` / `DITOLAK`                             | [member-service](./services/member-service.md)     | 01, 02 · M2-R01 |
| `verification`  | — (writes `profil_member`, issues the Member ID)             | —                                                                                                        | [member-service](./services/member-service.md)     | 02              |
| `screening`     | `skrining_awal`                                              | **`status_skrining`**: `MENUNGGU_SKRINING` → `SELESAI`; `status_kesehatan`: `HIJAU` / `KUNING` / `MERAH` | [screening](./services/screening-service.md)       | 03              |
| `schedules`     | `jadwal_member`                                              | `status_jadwal`: `TERJADWAL` / `SELESAI` / `DIBATALKAN`                                                  | [member-service](./services/member-service.md)     | 03, 05          |
| `agreements`    | `persetujuan_member`                                         | —                                                                                                        | [member-service](./services/member-service.md)     | 05              |
| `packages`      | `paket`, `harga_paket`                                       | —                                                                                                        | [membership](./services/membership-service.md)     | 04 · M2         |
| `invoices`      | `tagihan`, `bukti_pembayaran`                                | **`status_tagihan`**, `status_bukti`                                                                     | [membership](./services/membership-service.md)     | 04 · M2         |
| `membership`    | `periode_membership`                                         | active by date range (`mulai`–`berakhir`), no status column                                              | [membership](./services/membership-service.md)     | 04 · M2         |
| `passport`      | `paspor_sehat`, `baseline_paspor`                            | `status_data_baseline` per domain                                                                        | [passport](./services/passport-service.md)         | 05 · M1         |
| `program`       | `program_member`, `versi_program`                            | **`status_program`**: `MENUNGGU_PROGRAM` … `BERJALAN`                                                    | [program](./services/program-service.md)           | 06 · M5         |
| `coaching`      | — (books `SESI_COACHING` rows in `jadwal_member`)            | —                                                                                                        | [program](./services/program-service.md)           | 06              |
| `community`     | `acara_komunitas`, `peserta_acara`, `gambar_acara_komunitas` | `status_jadwal` per session, `kehadiran` per participant                                                 | [community](./services/community-service.md)       | M4              |
| `notifications` | `notifikasi`, `perangkat_push`                               | —                                                                                                        | [notification](./services/notification-service.md) | cross           |

### Planned, not built

| Item                                                           | Status                                                                                               |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| [reporting-service](./services/reporting-service.md)           | Not built. Audit rows stay in each service's `log_audit`; no read models, Member 360° or exports yet |
| **task-service** (tindak lanjut, X-R04 · B1)                   | Not built. Follow-up tasks with PIC, due date and reminders; the mobile `Tugas` tab is a placeholder |
| Full clinical screening (H/K/M versions, referrals, exam form) | Not built; the first screening lives in the member-service `screening` module                        |
| Daily passport entries and M3 compliance                       | Not built; `passport` holds the baseline only                                                        |
| Extracting modules into their own services                     | Not scheduled. The per-service docs keep the target design                                           |

Cross-cutting specs:

- [glossary.md](./glossary.md): code (EN) ↔ database (ID) ↔ SRS naming
- [cross-cutting.md](./cross-cutting.md): auth, RBAC matrix, communication, events, audit, errors, observability, security
- [golden-path.md](./golden-path.md): end-to-end sequence diagrams
- [infrastructure.md](./infrastructure.md): environments, CI, local dev, cost
- [mobile-app.md](./mobile-app.md): Expo app and staff dashboard structure

## 6. Monorepo layout

```
apps/
  mobile/                    Expo React Native app (members and staff)
  dashboard/                 Next.js staff dashboard (server components + server actions)
  gateway/                   public BFF (Hono)
services/
  identity-service/          modules: auth, hubs, users
  member-service/            modules: agreements, coaching, community, invoices, membership,
                             notifications, packages, passport, program, registration,
                             schedules, screening, verification
    src/app.ts                 createService(), auth, one <module>Controller per module
    src/modules/<module>/      one folder per OpenAPI tag:
      routes.ts                  createRoute() contracts and role guards
      controller.ts              handlers: request → service → response
      service.ts                 business rules, transactions, audit
      schema.ts                  Drizzle tables and enums the module owns
    src/shared/                views, params, guards used by several modules
    src/db/schema.ts           shared columns, hub_ref, service-kit/events tables
    drizzle/                   drizzle-kit SQL migrations
packages/
  contracts/                 Zod DTOs, event schemas, enums (roles, statuses), error codes, labels
  service-kit/               createService(), auth/JWKS + role/hub guards, errors, logger, health, idempotency, audit, internal client
  events/                    outbox table + publisher, push handler, processed_events idempotency
  storage/                   signed-URL upload/download helpers, object-key conventions
  ui/                        tokens, /web primitives for the dashboard, /native primitives for mobile
  typescript-config/, eslint-config/
Dockerfile                   one multi-stage image per service (SERVICE build arg)
docker-compose.yml           local Postgres, fake GCS, optional Pub/Sub emulator
```

The rules for where code goes live in [AGENTS.md](../../AGENTS.md#module-layout).

## 7. Roadmap → service mapping

The backend is delivered in phases ([roadmap](../roadmap/README.md)); Phase 1 = [registration](../roadmap/phase-1-registration.md). The week view below is the PO's parallel plan. Its service names are the v0.2 split; as built, everything outside identity lands in the member-service modules of §5.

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

| Definition of done                                                              | Owner(s) as built                                                        | Enforced by                                                                                                      |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Member can sign up and register; no duplicate Member ID                         | identity-service (`auth`), member-service `registration`, `verification` | Unique NIK and Member ID indexes; Member ID numbered under a per-prefix advisory lock (`domain/numbering.ts`)    |
| Doctor screening and referral handling are traceable                            | member-service `screening`                                               | `DOKTER`-only decision route, `log_audit` row per decision. Referrals and decision versions are **planned**      |
| Membership status ≠ program status; invoice not paid without Finance validation | member-service `invoices`, `membership`, `program`                       | Separate tables and status enums; proof verification is a Hub Admin route (no FINANCE role in the Phase 1 build) |
| Passport, tasks, compliance and community linked through one Member profile     | member-service modules → `profil_member.id`                              | One database, foreign keys to `profil_member`. Tasks, compliance and Member 360° are **planned**                 |
| Mobile/API/bucket access restriction tested; backup + restore tried             | gateway, service-kit, storage, infra                                     | Role and hub guards, signed URLs. Backup and restore drill **planned** with the GCP environments                 |
| UAT report, SRS gaps, next-phase estimate                                       | owner                                                                    | —                                                                                                                |

## 9. Open questions (from the PO report)

| Area                   | Question                                                                                                                                                                                                     | Blocks                                   |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------- |
| Clinical               | Red-flag list, restriction catalogue, exam format, referral targets, doctor validation                                                                                                                       | screening-service decision schema        |
| Membership             | Packages, activation conditions, dues method, discounts, payment tolerance                                                                                                                                   | membership-service pricing and gates     |
| Passport & Program     | Required fields, review calendar, baseline, consent text, task criteria, E/C/O/V formula                                                                                                                     | passport compliance rules, program tasks |
| Hub operations         | Pilot hubs, staff roles, assignments, number of Workspace accounts                                                                                                                                           | identity-service seed data, RBAC matrix  |
| Tech & privacy         | Domain ownership, data retention, privacy consent, GCP region (assumed asia-southeast2)                                                                                                                      | infra, retention jobs                    |
| Activation policy      | Can a **Kuning** member become active with restrictions? What does **Merah** require?                                                                                                                        | membership activation gate               |
| Member ID format       | Built as proposed, `LH-{HUB}-{YYMM}-{SEQ5}` (e.g. `LH-JKT01-2611-00007`). Still awaiting PO confirmation (P1-D06)                                                                                            | member-service                           |
| Registration (Phase 1) | Identity policy, mandatory fields, consent texts, verification approver, SLA calendar: see [Phase 1 Track 0](../roadmap/phase-1-registration.md#track-0-decisions-needed-from-po--management-due-wed-14-oct) | member-service                           |
