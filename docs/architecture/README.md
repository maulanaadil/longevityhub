# LongevityHub — Architecture Blueprint

> Status: **v0.3 (as built)** · 6 Nov 2026 · Sources: _8-Week CRM Development Roadmap & Cloud Cost Breakdown_ (PO report, 9 Oct 2026) and **SRS/FSD/PRD Sistem CRM ILCH v2.0** (ILCH-CRM-SPEC-002, 6 Oct 2026). v0.3 rewrites the blueprint to match the code on `dev`: two services plus a gateway, a Next.js staff dashboard next to the Expo app, and domain modules inside member-service instead of separate services. That split is now the target too ([ADR-002](#adr-002-two-services-notification-is-the-only-planned-split)): new domain work lands as member-service modules, and notification-service (extracted 7 Nov 2026) is the only other service. Designs that are not built yet are marked **planned**. Delivery is split into phases: see [roadmap](../roadmap/README.md).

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

| PO report                        | As built                                                                                                                                                | Reason                                                                                                                                                                                                         |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Next.js Web Admin + React Native | **Expo React Native app** for members and staff, plus a **Next.js staff dashboard** (`apps/dashboard`)                                                  | Members and field staff work on the phone; Hub Admin work (verification queue, payments, packages, schedules, community) also runs on desktop                                                                  |
| One Node.js REST API             | **gateway + identity-service + member-service** (TypeScript). Domain modules live inside member-service; the v0.2 split into 10 services is **dropped** | Each status still has one owner module. Only notification-service is planned as a new service ([ADR-002](#adr-002-two-services-notification-is-the-only-planned-split))                                        |
| Prisma                           | **Drizzle ORM**                                                                                                                                         | No codegen or engine, smaller images, faster Cloud Run cold start, SQL-first                                                                                                                                   |
| No queue                         | **Transactional outbox** in identity-service and member-service; Pub/Sub transport ready, not deployed                                                  | identity publishes user, role and hub events. member-service publishes only `notification.requested.v1` and consumes none: it pulls hubs over an internal call                                                 |
| —                                | **Bahasa Indonesia for data and content, English for code and logs**                                                                                    | Users and operators are Indonesian. DB tables/columns, enum values and user-facing text are Indonesian; see [cross-cutting §7](./cross-cutting.md#7-language--naming-convention) and [glossary](./glossary.md) |
| SRS M2.4 intake by Admin         | **Member self-service registration**: public sign-up in the app → Calon Member fills in and submits → Admin CRM reviews → Member Terverifikasi          | Members register themselves. The Admin keeps control through the review (contact check, duplicates, teach-back) before a Member ID is issued                                                                   |

## 2. Architecture principles

1. **One status, one owner.** The SRS says registration, membership, program and clinical status are separate states. Each one is owned by exactly one module and changes only there (see the catalog in §5).
2. **Database per deployable.** identity-service owns `identity_db`, member-service owns `member_db` and notification-service owns `notification_db`, each with its own DB user, on one Postgres instance. No cross-database joins: member-service refers to users and hubs by ID (`userId`, `hubId`) and keeps a `hub_ref` copy of hubs.
3. **Modules own their tables.** Inside member-service each module owns the tables and enums in its `schema.ts`. Other modules may read them in the same transaction; status changes go through the owning module's service. No projections, read models or events between modules.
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
    NOTIF["notification-service<br/>inbox · push"]
  end

  IDDB[(identity_db)]
  MEMDB[(member_db)]
  NOTIFDB[(notification_db)]
  GCS[(Cloud Storage<br/>private bucket)]
  EXPO[Expo Push Service]

  APP -->|HTTPS + JWT| GW
  DASH -->|server-side fetch + JWT| GW
  GW -->|/v1/auth · users · hubs · sessions| ID
  GW -->|member prefixes| MEM
  GW -->|/v1/me/notifications · devices| NOTIF
  MEM -.notification.requested.v1.-> NOTIF
  NOTIF --> NOTIFDB
  MEM -->|/internal/hubs · staff · users| ID
  ID --> IDDB
  MEM --> MEMDB
  MEM -.signed URLs.-> GCS
  APP -.upload/download via signed URL.-> GCS
  NOTIF -->|push| EXPO --> APP
```

identity-service and member-service write their events to an outbox. With `EVENT_TRANSPORT=pubsub` or `http` they are delivered to `POST /internal/events` of the subscribers. member-service publishes only `notification.requested.v1`, consumed by notification-service; locally it is delivered over `http` to `:8083`. identity events are not consumed yet.

## 4. Tech stack (ADR-lite)

| Concern        | Choice                                                                                                                                                                         | Rationale                                                                                                                                                                                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Language       | TypeScript everywhere (TS 7, Node 24 runtime, Bun as package manager, Turborepo)                                                                                               | One language across mobile, dashboard, contracts and services                                                                                                                                                                                                       |
| HTTP framework | **Hono** + `@hono/zod-openapi`                                                                                                                                                 | Small and quick to cold-start. Web-standard. OpenAPI generated from Zod and served by the gateway at `/v1/docs`                                                                                                                                                     |
| Validation     | **Zod 4** in `@repo/contracts`                                                                                                                                                 | One source of truth for DTOs, events, enums and Indonesian labels, shared with both clients                                                                                                                                                                         |
| Database       | PostgreSQL 16, **Drizzle ORM + drizzle-kit** migrations                                                                                                                        | Type-safe, SQL-first, no binary engine                                                                                                                                                                                                                              |
| Auth           | **In-house auth module** in identity-service: scrypt passwords, EdDSA access JWT + JWKS (`jose`), rotating refresh tokens with reuse detection, TOTP MFA for staff (`otpauth`) | Self-hosted, so data stays in Indonesia (UU PDP). Stateless JWT verification in each service. **ADR-001**: Better Auth was dropped because phone sign-up without OTP, custom claims and token-version revocation needed workarounds; revisit when OTP (P1) is added |
| Events         | Transactional outbox (`@repo/events`) with `log`, `http` and `pubsub` transports; sweep at `/internal/jobs/outbox-sweep`                                                       | At-least-once delivery with idempotent consumers (`processed_events`). identity-service and member-service publish; notification-service consumes                                                                                                                   |
| Files          | Cloud Storage private bucket, V4 signed URLs (`@repo/storage`); `fake-gcs-server` locally                                                                                      | Private bucket, time-limited URLs                                                                                                                                                                                                                                   |
| Push           | Expo push API called by notification-service (`PUSH_TRANSPORT=expo`, or `log`)                                                                                                 | member-service hands notices over through `notification.requested.v1`                                                                                                                                                                                               |
| Logs           | pino JSON with redaction, `x-request-id` and `traceparent` propagated                                                                                                          | OpenTelemetry tracing is **planned**, not installed                                                                                                                                                                                                                 |
| Testing        | Vitest; Testcontainers Postgres for service tests                                                                                                                              |                                                                                                                                                                                                                                                                     |
| CI             | GitHub Actions `verify` (lint, types, migration drift, tests, build) and Docker image builds on push to `dev`/`main`                                                           | Deploy to Cloud Run is **planned**: it waits for the GCP staging project (P1-D11). See [infrastructure.md](./infrastructure.md)                                                                                                                                     |
| Mobile         | Expo SDK 57, Expo Router (native tabs), TanStack Query, axios, Zustand, expo-secure-store, expo-notifications                                                                  | See [mobile-app.md](./mobile-app.md)                                                                                                                                                                                                                                |
| Dashboard      | Next.js 16 App Router, server components and server actions, Tailwind with `@theme` tokens, `@repo/ui/web` primitives                                                          | See [mobile-app.md §5](./mobile-app.md#5-staff-dashboard-appsdashboard)                                                                                                                                                                                             |
| Conventions    | UUIDv7 IDs, `/v1` URL versioning, RFC 9457 `problem+json`, `Idempotency-Key`, UTC storage                                                                                      | See [cross-cutting.md](./cross-cutting.md)                                                                                                                                                                                                                          |

### ADR-002: Two services; notification is the only planned split

**Decision (6 Nov 2026; notification extracted 7 Nov 2026).** The backend is gateway + identity-service + member-service + notification-service. Screening, membership and dues, passport, program, community, reporting and follow-up tasks are member-service modules, now and in the plan, sharing `member_db`. The one service split out of member-service is [notification-service](./services/notification-service.md), extracted on 7 Nov 2026 so notification work continues on its own. The v0.2 split into 10 domain services is dropped.

**Why.** One team ships the MVP. The domain flows are one chain (verify → screen → pay → passport → program), and every gate reads the previous step's status. In one database each gate is a read inside the same transaction. With separate services the same gate needs events, projections, sync fallbacks and rebuild endpoints. That machinery costs more than it buys at pilot scale (2 hubs).

**When to split a module out.** Notification splits because its runtime profile differs from the request path: retries, provider receipts, quiet hours, scheduled sends, and later email, WhatsApp and SMS providers. Every other module stays in member-service until scale gives a concrete reason, such as load that one deployable cannot absorb (measured, not expected) or a separate team owning the module. Data sensitivity alone is not a reason: sensitive data is protected by guards, encryption and audit inside member-service ([cross-cutting §6](./cross-cutting.md#6-security--privacy)). A later split stays cheap because each module already owns its tables, routes and status.

**Not services.** Uploads stay in `@repo/storage` (signed URLs, the client uploads straight to Cloud Storage) and logging stays in `service-kit` (pino to stdout, shipped by Cloud Run), so there is no shared platform service. Analytics means business reporting (M3/M4/M5, hub stats, KPIs) and is the member-service `reporting` module: SQL over `member_db`, then indexes, a read replica or a BigQuery export if it gets slow. Product analytics (app usage) is out of MVP scope and would be a client SDK, not a service.

### ADR-003: Midtrans Snap in the `invoices` module, transfer proof as fallback

**Decision (8 Nov 2026).** Members pay through Midtrans Snap (virtual account, QRIS, e-wallet, card). The Midtrans adapter lives in the member-service `invoices` module, not in a payment service, because a paid invoice opens the membership period and the passport in the same transaction. The bank transfer with proof upload and Admin Hub verification stays unchanged as the fallback. Both paths call one `markInvoicePaid` and record `metode_pembayaran`.

**How it stays safe.** A Snap settlement counts as the proof required by SOP Registrasi langkah 9. The notification (`POST /v1/payments/midtrans/notification`, public at the gateway) is checked against its `signature_key`, but it is only a hint. The status is always re-read from the Core API, and the amount must match `tagihan.total` before the invoice turns `LUNAS`. Every attempt gets its own `order_id` (`{MIDTRANS_ORDER_PREFIX}-{nomor_tagihan}-{n}`; the prefix keeps environments that share one sandbox merchant apart). A checkout is only handed to the member after the invoice is re-checked under its lock, so a cancel or proof that lands while Snap answers wins. Cancelling an invoice or sending a transfer proof first expires its open checkouts (best effort, so the fallback works while Midtrans is down). When money arrives twice (a settlement on a cancelled or already-paid invoice, or online payment while a transfer proof waits), the invoice is paid once, the duplicate is audited as `invoice.refund_needed` and Admin Hub gets a `PEMBAYARAN_PERLU_REFUND` notification for Finance to refund by hand. A refund or chargeback after settlement is stored and audited (`invoice.midtrans_reversed`); revoking the membership is a business decision left to staff.

## 5. Service catalog

### Deployables

| Deployable                                                 | Owns                                                                                                                                                      | Database          |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| [gateway](./services/gateway.md)                           | No DB. JWT check, prefix routing, rate limits, `GET /v1/me` (identity user + member registration), OpenAPI docs                                           | —                 |
| [identity-service](./services/identity-service.md)         | Users, sessions, roles, **hubs** (+ timezone), role assignment, MFA, invitations, password reset, JWKS. Modules: `auth`, `hubs`, `users`. Status: account | `identity_db`     |
| [member-service](./services/member-service.md)             | Everything about the member after sign-up, in the modules below                                                                                           | `member_db`       |
| [notification-service](./services/notification-service.md) | In-app inbox, push device tokens and Expo push. Consumes `notification.requested.v1`. Module: `notifications`                                             | `notification_db` |
| `apps/mobile`                                              | Expo app for members and staff, see [mobile-app.md](./mobile-app.md)                                                                                      | —                 |
| `apps/dashboard`                                           | Next.js staff dashboard, see [mobile-app.md §5](./mobile-app.md#5-staff-dashboard-appsdashboard)                                                          | —                 |

### member-service modules

| Module          | Owns (tables)                                                | Owned status                                                                                             | Design doc                                         | Flow / SRS      |
| --------------- | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | --------------- |
| `registration`  | `profil_member`, `dokumen_pendaftaran`                       | **`status_registrasi`**: `MENUNGGU_VERIFIKASI` → `TERVERIFIKASI` / `DITOLAK`                             | [member-service](./services/member-service.md)     | 01, 02 · M2-R01 |
| `verification`  | — (writes `profil_member`, issues the Member ID)             | —                                                                                                        | [member-service](./services/member-service.md)     | 02              |
| `screening`     | `skrining_awal`                                              | **`status_skrining`**: `MENUNGGU_SKRINING` → `SELESAI`; `status_kesehatan`: `HIJAU` / `KUNING` / `MERAH` | [screening](./modules/screening.md)                | 03              |
| `schedules`     | `jadwal_member`                                              | `status_jadwal`: `TERJADWAL` / `SELESAI` / `DIBATALKAN`                                                  | [member-service](./services/member-service.md)     | 03, 05          |
| `agreements`    | `persetujuan_member`                                         | —                                                                                                        | [member-service](./services/member-service.md)     | 05              |
| `packages`      | `paket`, `harga_paket`                                       | —                                                                                                        | [membership](./modules/membership.md)              | 04 · M2         |
| `invoices`      | `tagihan`, `bukti_pembayaran`, `transaksi_midtrans`          | **`status_tagihan`**, `status_bukti`, `status_transaksi_midtrans`                                        | [membership](./modules/membership.md)              | 04 · M2         |
| `membership`    | `periode_membership`                                         | active by date range (`mulai`–`berakhir`), no status column                                              | [membership](./modules/membership.md)              | 04 · M2         |
| `passport`      | `paspor_sehat`, `baseline_paspor`                            | `status_data_baseline` per domain                                                                        | [passport](./modules/passport.md)                  | 05 · M1         |
| `program`       | `program_member`, `versi_program`                            | **`status_program`**: `MENUNGGU_PROGRAM` … `BERJALAN`                                                    | [program](./modules/program.md)                    | 06 · M5         |
| `coaching`      | — (books `SESI_COACHING` rows in `jadwal_member`)            | —                                                                                                        | [program](./modules/program.md)                    | 06              |
| `community`     | `acara_komunitas`, `peserta_acara`, `gambar_acara_komunitas` | `status_jadwal` per session, `kehadiran` per participant                                                 | [community](./modules/community.md)                | M4              |
| `notifications` | — (writes `outbox`)                                          | —                                                                                                        | [notification](./services/notification-service.md) | cross           |

### Planned, not built

The module docs in [`modules/`](./modules/) hold the target design of each member-service module.

| Item                                                           | Where it lands                                                                                                 |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| [`reporting` module](./modules/reporting.md)                   | member-service. Member 360°, action center, dashboards and exports as queries over `member_db`; no read models |
| **`tasks` module** (tindak lanjut, X-R04 · B1)                 | member-service. Follow-up tasks with PIC, due date and reminders; the mobile `Tugas` tab is a placeholder      |
| Full clinical screening (H/K/M versions, referrals, exam form) | member-service [`screening` module](./modules/screening.md), next to `skrining_awal`                           |
| Daily passport entries and M3 compliance                       | member-service [`passport` module](./modules/passport.md); today it holds the baseline only                    |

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
                             notifications (notify only), packages, passport, program, registration,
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
  notification-service/      module: notifications (inbox, push devices, event consumer)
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

The backend is delivered in phases ([roadmap](../roadmap/README.md)); Phase 1 = [registration](../roadmap/phase-1-registration.md). The week view below is the PO's parallel plan. The names in "Modules in focus" are member-service modules (§5); only identity and gateway are other services.

| Week | Dates          | Theme                                | Modules in focus                                                                  | Gate                                                                                   |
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
| Clinical               | Red-flag list, restriction catalogue, exam format, referral targets, doctor validation                                                                                                                       | `screening` module decision schema       |
| Membership             | Packages, activation conditions, dues method, discounts, payment tolerance                                                                                                                                   | `packages` / `membership` gates          |
| Passport & Program     | Required fields, review calendar, baseline, consent text, task criteria, E/C/O/V formula                                                                                                                     | passport compliance rules, program tasks |
| Hub operations         | Pilot hubs, staff roles, assignments, number of Workspace accounts                                                                                                                                           | identity-service seed data, RBAC matrix  |
| Tech & privacy         | Domain ownership, data retention, privacy consent, GCP region (assumed asia-southeast2)                                                                                                                      | infra, retention jobs                    |
| Activation policy      | Can a **Kuning** member become active with restrictions? What does **Merah** require?                                                                                                                        | membership activation gate               |
| Member ID format       | Built as proposed, `LH-{HUB}-{YYMM}-{SEQ5}` (e.g. `LH-JKT01-2611-00007`). Still awaiting PO confirmation (P1-D06)                                                                                            | member-service                           |
| Registration (Phase 1) | Identity policy, mandatory fields, consent texts, verification approver, SLA calendar: see [Phase 1 Track 0](../roadmap/phase-1-registration.md#track-0-decisions-needed-from-po--management-due-wed-14-oct) | member-service                           |
