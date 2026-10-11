# Phase 1: Registration (Non-Member → Calon Member → Member Terverifikasi)

|                    |                                                                                                                                                                                                                                                                                                                                                     |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Window**         | W1–W2 · Mon 12 Oct – Fri 23 Oct 2026 (10 working days)                                                                                                                                                                                                                                                                                              |
| **Goal**           | A Non-Member **signs up in the app** and is a **Calon Member** from then on. They fill in and submit their registration. An **Admin CRM reviews** it (fix requests, approve, reject). On approval the person becomes a **Member** with a unique Member ID. All of it is hub-scoped, audited and idempotent                                          |
| **Services**       | `gateway`, `identity-service`, `member-service` + shared packages                                                                                                                                                                                                                                                                                   |
| **Specs**          | [identity-service](../architecture/services/identity-service.md) · [member-service](../architecture/services/member-service.md) · [cross-cutting](../architecture/cross-cutting.md) · [glossary](../architecture/glossary.md) · [golden path A](../architecture/golden-path.md#a-non-member--calon-member--member-terverifikasi-flows-0102-phase-1) |
| **SRS**            | M2-R01, M2-R02, M2-R03 · M2.2, M2.3 (registration ≠ membership) · X-R01…X-R05, X-R07 · NF-04, NF-05                                                                                                                                                                                                                                                 |
| **Suggested team** | BE-1 (platform/identity/gateway), BE-2 (member-service), PO (decisions, UAT), QA part-time                                                                                                                                                                                                                                                          |

## Scope

**In:** public member sign-up · Calon Member self-service registration (hub, identity, contact, address, emergency contact, community origin, preferences, interest/referral, identity document) · versioned consents + rights & obligations acknowledgement · submit with member-side requirement check · Admin review queue with SLA · contact check, teach-back, duplicate review · request fixes / approve / reject · Member ID · correction requests after verification · staff accounts with MFA, roles, hubs · audit log · staging deployment.

**Out (later phases):** screening (Doctor H/K/M), packages/invoices/payments, **Membership Aktif**, generic task service, push/email/WA notifications, OTP, mobile app UI (the API is exercised with an HTTP collection), bulk import (X-R06), merging two verified profiles, Admin registering on behalf of a member.

---

## Track 0: Decisions needed from PO / Management (due Wed 14 Oct)

If a decision is late, development continues with the default, stored as **versioned config/seed labelled `DRAF`**, so changing it later needs no code change.

| ID     | Decision                                                                                                         | Default until decided                                                                                                     | Owner                      |
| ------ | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| P1-D01 | Pilot hubs: code, name, city, timezone                                                                           | `JKT01` (WIB), `DPS01` (WITA)                                                                                             | Management                 |
| P1-D02 | Staff per role for UAT (synthetic in staging)                                                                    | 1 user per staff role per hub                                                                                             | Management                 |
| P1-D03 | Identity policy: KTP/NIK mandatory? Passport/KITAS for foreigners? Document upload required?                     | identity type + number required; upload required                                                                          | Management / Data Lead     |
| P1-D04 | Mandatory fields + requirement list v1 (member side / admin side)                                                | [member-service requirements](../architecture/services/member-service.md#requirements-aturan_registrasi-v1-po-to-confirm) | Program / Data Lead        |
| P1-D05 | Consent texts v1 (PRIVASI, KOMUNIKASI, FOTO, HAK_KEWAJIBAN) + which are mandatory; rights & obligations material | placeholder `DRAF v1`; PRIVASI + HAK_KEWAJIBAN mandatory                                                                  | Management / Clinical Lead |
| P1-D06 | Member ID format                                                                                                 | `LH-{KODEHUB}-{YYMM}-{SEQ5}`                                                                                              | Management                 |
| P1-D07 | Approval: ADMIN_CRM alone, or a second approver (HUB_LEAD)?                                                      | ADMIN_CRM alone (config flag ready)                                                                                       | Operations                 |
| P1-D08 | Phone OTP at sign-up (WhatsApp/SMS, outside budget) or Admin confirms the phone during review?                   | Admin confirms by call/WA during review                                                                                   | Management / IT            |
| P1-D09 | Review SLA and business-day calendar                                                                             | ≤ 2 business days, Mon–Fri 08:00–17:00 hub time, 2026 national holidays                                                   | Operations                 |
| P1-D10 | Referral source list; days before an inactive draft is archived                                                  | `TEMAN_KELUARGA`, `KOMUNITAS`, `MEDIA_SOSIAL`, `ACARA`, `TENAGA_KESEHATAN`, `LAINNYA`; 30 days                            | Operations                 |
| P1-D11 | GCP billing account, staging project, GitHub org access, region `asia-southeast2`                                | — (**blocks P1-G04**)                                                                                                     | IT / Management            |

---

## Track A: Platform foundation (BE-1 · Day 1–4)

- [x] **P1-A01 Clean the scaffold.** Remove `apps/web`, `apps/docs`, `packages/ui`. Add `services/*` to root `workspaces`. Before editing `turbo.json`, read the installed turbo `docs/` (see AGENTS.md). Define tasks `build`, `dev`, `lint`, `check-types`, `test`, `db:generate`, `db:migrate`.
      _Done when:_ `bun install && bun run build && bun run check-types` pass.
- [x] **P1-A02 Tooling presets.** Add a `node` preset to `packages/typescript-config` (ESM, `NodeNext`, strict) and a `node` preset to `packages/eslint-config`. Services are bundled with **tsdown** into `dist/`. Workspace packages are consumed as TS source.
- [x] **P1-A03 `packages/contracts`.** Zod 4 schemas: roles + Phase 1 status enums ([glossary](../architecture/glossary.md)), `problem+json` + error codes, pagination, event envelope + Phase 1 event payloads, request/response DTOs for identity and member APIs.
- [x] **P1-A04 `packages/service-kit`.** `createService()` (Hono + `@hono/zod-openapi`), request-id/`traceparent`, pino logger **with PII redaction**, `problem+json` handler (**Indonesian `title`/`detail`, English `code`**), JWT verification via JWKS (`jose`), guards `requireRole` / `requireHub` / `requireSelf` + repository `scope` helper, `Idempotency-Key` middleware (24 h), `If-Match` → `412`, `/healthz` + `/readyz`, OpenAPI + Scalar (non-prod), `internalClient()` (Google ID token; dev header **refused in production**), Zod env config.
- [x] **P1-A05 DB helpers.** `baseColumns()` (`id` uuidv7, `dibuat_pada`, `diperbarui_pada`, `dibuat_oleh`, `diperbarui_oleh`, `versi`), transaction wrapper, `audit(tx, …)` writing `log_audit` + outbox in the same transaction, migration runner.
- [x] **P1-A06 `packages/events`.** `outbox` table, after-commit publisher + `/internal/jobs/outbox-sweep`, Pub/Sub push handler with OIDC verification + `processed_events` dedupe, emulator support.
- [x] **P1-A07 `packages/storage`.** Signed PUT/GET URLs (GCS + fake-gcs), key convention `{service}/{hubId}/{profileId}/{uuid}`, MIME/size allowlist (PDF/JPG/PNG, ≤ 10 MB).
- [x] **P1-A08 Local environment.** `docker-compose.yml` (Postgres 16 creating `identity_db` + `member_db` and their users; Pub/Sub emulator; fake-gcs-server), `scripts/dev-pubsub.ts`, `.env.example` per service. `bun run dev` starts gateway `:8080`, identity `:8081`, member `:8082`.
- [x] **P1-A09 Test harness.** Vitest workspace, Testcontainers Postgres, data factories, an e2e helper that drives flows **through the gateway**.
- [x] **P1-A10 CI.** GitHub Actions on PR: `turbo run lint check-types test --affected` + a check that Drizzle migrations are in sync. Shared multi-stage `Dockerfile` (`turbo prune` → build → `node:24-slim`, non-root).

## Track B: identity-service (BE-1 · Day 3–6)

- [x] **P1-B01 Scaffold + auth module** (ADR-001: in-house instead of Better Auth). JWT (EdDSA, JWKS), TOTP, phone or email + password sign-in. **Public sign-up enabled for members only** (always role `MEMBER`; phone required, email optional; one account per phone).
- [x] **P1-B02 Schema.** `hub`, `penugasan_peran`, `undangan` (staff), `user` additional fields (`telepon`, `status_akun`, `versi_token`, `profil_member_id`), `log_audit`, `outbox`, `idempotency_keys`.
- [x] **P1-B03 Token claims.** `roles`, `hubIds` (effective assignments), `memberId` (= profile id), `mfa`. Refresh is rejected when `versi_token` changed.
- [x] **P1-B04 Hub API.** CRUD (SUPER_ADMIN_IT) including `zona_waktu`. Emits `hub.created/updated.v1`. A public `GET /v1/hubs` (active hubs only) feeds the hub picker in registration.
- [x] **P1-B05 Member sign-up.** Phone normalised to E.164, password policy (≥ 10 chars, breached-list check), emits `user.registered.v1`. Internal `link-profile` and `deactivate` endpoints for member-service.
- [x] **P1-B06 Staff onboarding.** Invitation → accept (password) → **mandatory TOTP** → staff APIs unlocked. Role assignment/revocation with effective dates. HUB_LEAD can invite only ADMIN_CRM/HEALTH_COACH in their own hub.
- [x] **P1-B07 Account controls.** Lockout (5 fails / 15 min), deactivate/reactivate/unlock, revoke all sessions, staff-assisted reset link (X-R01 recovery without OTP). Everything audited.
- [x] **P1-B08 Seed.** Hubs (P1-D01) + staff per role (P1-D02). Dev-only console output of TOTP secrets.
- [x] **P1-B09 Tests.** Sign-up creates only `MEMBER`, duplicate phone rejected, claims per role, MFA gating, grant restrictions, token-version revocation, lockout, audit rows.

## Track C: gateway (BE-1 · Day 5–6)

- [x] **P1-C01 Edge.** JWT verify, staff MFA enforcement, rate limiting (**strict on sign-up and sign-in**: per IP and per phone), request id, security headers.
- [x] **P1-C02 Routing.** `/v1/auth|users|hubs|sessions/*` → identity. `/v1/me/registration*`, `/v1/me/profile`, `/v1/me/correction-requests`, `/v1/me/consents/*`, `/v1/consent-texts`, `/v1/registrations/*`, `/v1/profiles/*`, `/v1/duplicate-candidates/*`, `/v1/correction-requests/*` → member. Forward `X-User-Authorization` and attach a Google ID token upstream.
- [x] **P1-C03 `GET /v1/me`.** identity (user, roles, hubs) + registration summary (status, open member-side gaps, Member ID).
- [x] **P1-C04 Docs.** Combined OpenAPI at `/v1/docs` (non-prod).

## Track R: member-service, Calon Member self-service (BE-2 · Day 3–8)

- [x] **P1-R01 Scaffold + schema.** Migrations for every table in [member-service: Owned tables](../architecture/services/member-service.md#owned-tables) + `outbox`, `processed_events`, `idempotency_keys`.
- [x] **P1-R02 Hub projection.** Consume `hub.created/updated.v1` into `hub_ref`, with a startup backfill. _This proves the event pipeline before Phase 2 depends on it._
- [x] **P1-R03 Normalisation & protection.** Phone → E.164 (`libphonenumber-js`), email lower-case, `nama_normal` (trim, case-fold, strip titles), identity number AES-GCM + HMAC (keys from env / Secret Manager).
- [x] **P1-R04 Create registration.** `POST /me/registration` right after sign-up → `BELUM_LENGKAP` profile linked to the account (idempotent). The `user.registered.v1` consumer creates it if the app call was lost. Emits `registration.created.v1`.
- [x] **P1-R05 Registration sections.** `GET /me/registration`, `PUT /me/registration/sections/:section` (`hub`, `identity`, `contact`, `address`, `community-origin`, `preferences`, `interest`) with partial validation and `If-Match`. Emergency contacts CRUD (shared contact needs a reason). **Editable only in `BELUM_LENGKAP`, or only the flagged sections in `PERLU_PERBAIKAN`.**
- [x] **P1-R06 Identity document.** Upload URL → confirm. Private object.
- [x] **P1-R07 Consents.** Seed `teks_persetujuan` `DRAF v1` (P1-D05). `GET /consent-texts`, `POST /me/registration/consents` (decision per version, method `DIGITAL`, device info) + rights & obligations acknowledgement. `POST /consent-texts` (HUB_LEAD, new version, forward-only). **Optional consents never block** (X-R02).
- [x] **P1-R08 Requirement engine.** Seed `aturan_registrasi` v1 (P1-D04) with member-side and admin-side codes. Pure evaluator, unit-tested per code. Gaps synced on every change, with PIC = member for member-side gaps and PIC = reviewer for admin-side gaps (M2-R02).
- [x] **P1-R09 Submit.** `POST /me/registration/submit`: member-side requirements → `422 REQUIREMENTS_NOT_MET` with gaps, **or** `MENUNGGU_REVIEW` + lock + review due (+2 business days, hub time) + duplicate detection (identity HMAC, phone, email, name + DOB; **same name alone ≠ duplicate**) → `kandidat_duplikat`. Neutral response, so existing data is never revealed. Emits `registration.submitted.v1`.

## Track V: Admin review & verification (BE-2 + BE-1 · Day 8–12)

- [x] **P1-V01 Review queue.** `GET /registrations?status=&hubId=&overdue=` (oldest first, SLA due), `GET /registrations/:profileId` (submission, duplicates, document links, review history), `POST /claim` (reviewer = PIC, opens a `review_registrasi` round).
- [x] **P1-V02 Admin checks.** `POST /contact-logs` (call/WA; `contactVerified` sets `telepon_terverifikasi_pada`), `POST /teach-back`, document download URL (5 min, audited), role-filtered identity number.
- [x] **P1-V03 Duplicate review.** `GET /duplicate-candidates`, `POST /resolve` (HUB_LEAD): `BUKAN_DUPLIKAT` (reason) or `GUNAKAN_PROFIL_LAMA` (link the new account to the existing profile via identity `link-profile`, archive the new profile).
- [x] **P1-V04 Request fixes.** Notes per section → `PERLU_PERBAIKAN`, unlocks only the flagged sections. Emits `registration.fixes_requested.v1`. The resubmit runs P1-R09 again as a new round.
- [x] **P1-V05 Approve.** Evaluate all requirements → `409 REQUIREMENTS_NOT_MET` + gaps, **or** in one transaction: lock `urutan_nomor_member`, issue `nomor_member` only if empty, `TERVERIFIKASI`, close the round, audit, emit `member.verified.v1`. Idempotent and safe under concurrent calls. Optional HUB_LEAD second approval behind a flag (P1-D07).
- [x] **P1-V06 Reject.** Reason → `DITOLAK`, deactivate the account via identity, emit `registration.rejected.v1`.
- [x] **P1-V07 After verification.** `GET /me/profile` (Member ID), `POST /me/correction-requests` + admin decide (applies the change with audit), `POST /me/consents/:id/withdraw` (a mandatory consent → back to `PERLU_PERBAIKAN`, Member ID kept, `member.reverification_required.v1`).
- [x] **P1-V08 Internal reads.** `/internal/profiles/:id/summary`, paginated `/internal/snapshots/profiles` (Phase 2 backfill).
- [x] **P1-V09 Draft housekeeping job.** Archive `BELUM_LENGKAP` drafts inactive for N days (P1-D10). Cloud Scheduler endpoint.

## Track G: Quality, security & delivery (all · Day 8–14)

- [x] **P1-G01 SRS-mapped test suite.** Automate the [test scenarios](#phase-1-test-scenarios) as e2e tests through the gateway.
- [x] **P1-G02 Access-control tests.** Role × endpoint matrix from [cross-cutting §1.3](../architecture/cross-cutting.md#13-permission-matrix-mvp), table-driven (X-R01).
- [x] **P1-G03 Integrity tests.** Idempotent retries, concurrent approve, stale `If-Match` → `412`, editing while `MENUNGGU_REVIEW` → rejected (NF-05, X-R07).
- [ ] **P1-G04 GCP staging bootstrap** _(blocked by P1-D11)_. Project, Artifact Registry, Cloud SQL shared-core (`identity_db`, `member_db`), private bucket, Secret Manager (DB passwords, identity-number key + HMAC key, JWT signing key, MFA key), Pub/Sub topics + subscriptions, service accounts, WIF, Cloud Run (gateway public; identity and member IAM-only), Scheduler (`outbox-sweep`, draft housekeeping), budget alert.
- [ ] **P1-G05 CD.** On merge to `main`: build affected images → migration job → deploy staging → smoke test.
- [x] **P1-G06 Demo kit.** Synthetic seed (registrations in every status, duplicate cases), Bruno/HTTP collection for the full journey (sign-up → approve), walkthrough script.
- [ ] **P1-G07 Observability baseline.** Logs verified to contain **no identity number/phone in clear text**. Alerts for 5xx/latency, outbox lag, sign-up spikes.
- [ ] **P1-G08 Phase sign-off.** Demo to PO. UAT log (build, tester, steps, result, evidence, pass/fail). Update the open-decisions list.

---

## Implementation status

_Updated 12 Oct 2026._ Tracks A, B, C, R and V are built. Quality items G01–G03 and G06 are done. G04/G05 (GCP staging + CD) are blocked by P1-D11, and G07/G08 still need the staging environment and the PO.

| Area             | Where                                                       | Verified by                                                                                                                                                                                                                                                                 |
| ---------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shared packages  | `packages/{contracts,service-kit,events,storage}`           | `packages/service-kit/test` (business-day SLA, time zones, PII crypto, phone normalisation, problem+json)                                                                                                                                                                   |
| identity-service | `services/identity-service`                                 | `test/identity.test.ts`: sign-up, duplicate phone, weak password, lockout, refresh rotation + reuse detection, staff invitation + mandatory TOTP, HUB_LEAD grant limits, token-version revocation, hubs + ETag, append-only audit, idempotent retry, member-event consumers |
| member-service   | `services/member-service`                                   | `test/registration.test.ts` + `test/domain.test.ts`: P1-T01, T03–T15, T17, T18, T20 and the hub-event projection                                                                                                                                                            |
| gateway          | `apps/gateway`                                              | `test/e2e.test.ts`: full journey through the gateway with both services and real Postgres, MFA-pending block, `/internal/*` hidden, merged OpenAPI, sign-up rate limit                                                                                                      |
| Live stack       | `docker-compose.yml`, `apps/gateway/scripts/demo-phase1.ts` | Demo run against the built bundles + Postgres + fake-gcs: sign-up → fix requested → resubmit → approve → `LH-JKT01-2610-00001`                                                                                                                                              |
| Delivery         | `Dockerfile`, `.github/workflows/ci.yml`                    | Identity image built and smoke-tested locally (`/readyz`, JWKS). CI not yet run on GitHub                                                                                                                                                                                   |

Deviations from the plan above:

- **ADR-001, auth.** Better Auth was replaced by an in-house module built from standard primitives (scrypt, `jose` EdDSA/JWKS, rotating refresh tokens with reuse detection, `otpauth` TOTP). Phone sign-up without OTP, custom claims and token-version revocation all fought the library.
- **Event-driven side effects.** identity-service links the profile on `registration.created.v1`, and deactivates rejected accounts on `registration.rejected.v1`, instead of member-service calling it synchronously.
- `approve` returns **422** (not 409) when requirements are missing, the same as `submit`.
- Locally, document upload uses the HTTP **method returned by the API**: POST on the fake-gcs emulator, PUT on real GCS.
- Local development delivers events over HTTP (`EVENT_TRANSPORT=http`). The Pub/Sub emulator is optional.

Still open in Phase 1: G04 (GCP staging), G05 (CD), G07 alerting (log redaction is configured, but alerts need Cloud Monitoring), G08 (demo + UAT sign-off), and every Track 0 decision (defaults are in place as `DRAF` config).

## Phase 1 test scenarios

| ID     | Scenario                                                                                        | Expected result                                                                                                                                         | SRS            |
| ------ | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| P1-T01 | Non-Member signs up with a phone and no email                                                   | Account `MEMBER`, profile `BELUM_LENGKAP` (Calon Member)                                                                                                | M2.2           |
| P1-T02 | Sign-up with an already registered phone; sign-up attempt with a staff role                     | Both rejected                                                                                                                                           | X-R01          |
| P1-T03 | Submit with missing mandatory fields / without the mandatory consent                            | `422` with member-side gaps. Status stays `BELUM_LENGKAP`                                                                                               | M2-R02, M2-R03 |
| P1-T04 | Optional `FOTO` consent declined                                                                | Submit and approval still allowed                                                                                                                       | X-R02          |
| P1-T05 | Submit on Fri 16:00 at a WITA hub                                                               | `MENUNGGU_REVIEW`, review due 2 business days later in WITA                                                                                             | review SLA     |
| P1-T06 | Member edits the registration while `MENUNGGU_REVIEW`                                           | Rejected (locked)                                                                                                                                       | —              |
| P1-T07 | Admin requests fixes on `contact`; member edits `identity` and `contact`                        | Only `contact` is accepted. Resubmit opens round 2. History keeps both rounds                                                                           | M2.4           |
| P1-T08 | Approve without a phone check / without teach-back                                              | `409` with admin-side gaps, PIC = reviewer                                                                                                              | M2-R02, M2.3   |
| P1-T09 | Second account with the same identity number; same name with different DOB; shared family phone | First: `kandidat_duplikat`, member sees a neutral message, approval blocked until HUB_LEAD resolves. Second: no duplicate. Third: allowed with a reason | M2-R01, M2.2   |
| P1-T10 | Duplicate resolved as `GUNAKAN_PROFIL_LAMA`                                                     | New account linked to the existing profile and Member ID. The new profile is archived                                                                   | M2-R01         |
| P1-T11 | Approve called twice and concurrently                                                           | Exactly one Member ID, both calls return it                                                                                                             | M2-R01, NF-05  |
| P1-T12 | Admin rejects                                                                                   | `DITOLAK` + reason, the account can no longer sign in                                                                                                   | X-R03          |
| P1-T13 | New consent version published after some decisions                                              | Old decisions keep their version. The new version applies from `berlaku_mulai`                                                                          | X-R05, X-T03   |
| P1-T14 | Verified member withdraws a mandatory consent                                                   | `PERLU_PERBAIKAN`, Member ID unchanged, event emitted                                                                                                   | M2.3           |
| P1-T15 | Member A requests Member B's registration, profile or document URL                              | Rejected without leaking detail, attempt audited                                                                                                        | X-R01, X-T01   |
| P1-T16 | ADMIN_CRM of hub A opens a hub B registration                                                   | Rejected                                                                                                                                                | X-R01          |
| P1-T17 | DOKTER / HEALTH_COACH / FINANCE read a profile                                                  | No identity number in the response                                                                                                                      | A2             |
| P1-T18 | Submit retried with the same `Idempotency-Key` after a dropped connection                       | One submission. The retry gets the original response                                                                                                    | X-R07, X-T02   |
| P1-T19 | Staff without TOTP calls a staff API; HUB_LEAD tries to grant DOKTER                            | Both rejected                                                                                                                                           | NF-04          |
| P1-T20 | Verified member submits a correction                                                            | The value changes only after admin approval, with audit                                                                                                 | A2, X-R03      |
| P1-T21 | Inspect audit and logs for all of the above                                                     | Audit has user, time, object, before/after, reason, source. No identity number/phone in logs                                                            | X-R03, NF-04   |

## Day-by-day plan

| Day | Date       | BE-1             | BE-2                           | PO / QA                                                                 |
| --- | ---------- | ---------------- | ------------------------------ | ----------------------------------------------------------------------- |
| 1   | Mon 12 Oct | A01–A03          | A03 (contracts with BE-1), A08 | Kickoff, start D01–D11                                                  |
| 2   | Tue 13 Oct | A04              | A05, A07                       | Decisions D01, D03, D06, D08                                            |
| 3   | Wed 14 Oct | A06, A09, A10    | R01, R03                       | **Decisions deadline**                                                  |
| 4   | Thu 15 Oct | B01–B03          | R02, R04                       | Write UAT scenarios (P1-T01…T21)                                        |
| 5   | Fri 16 Oct | B04–B05, C01     | R05                            | **W1 gate**: member sign-up, staff login, healthcheck, role restriction |
| 6   | Mon 19 Oct | B06–B08, C02–C04 | R06–R07                        | G04 GCP bootstrap (with IT)                                             |
| 7   | Tue 20 Oct | B09, G04/G05     | R08–R09                        |                                                                         |
| 8   | Wed 21 Oct | V03, V06, G02    | V01–V02, V04                   |                                                                         |
| 9   | Thu 22 Oct | G03, G07         | V05, V07                       |                                                                         |
| 10  | Fri 23 Oct | G05, G06         | V08–V09, G01                   | **W2 gate / Phase 1 demo** (G08)                                        |

Buffer: if decisions or GCP access slip, move P1-V09 (draft housekeeping), P1-V07 correction requests and P1-G05 (CD automation; deploy manually instead) into early W3 first.

## Definition of done (Phase 1)

- [ ] Demo on **staging** via the API collection: sign-up → Calon Member fills in → submit → fixes requested → resubmit → approved → Member ID visible to the member.
- [ ] P1-T01…P1-T21 automated and green in CI. UAT log recorded.
- [ ] No duplicate Member ID under concurrency. Duplicate policy works per M2.2 without revealing existing data to members.
- [ ] Every Phase 1 table/column/status is in the [glossary](../architecture/glossary.md). DB naming is in Indonesian, code in English.
- [ ] Audit present for every state change. No PII in logs.
- [ ] OpenAPI docs published (non-prod). `member.verified.v1` and the snapshot endpoint are ready for Phase 2 consumers.
- [ ] Open decisions (Track 0) either closed or tracked with an owner and date.

## Handover to Phase 2

Phase 2 (screening + membership) starts from `member.verified.v1` and backfills from `/internal/snapshots/profiles`. Emergency-contact verification becomes an **activation** gate there (M2-T02). Push notifications for "fixes requested / approved" also arrive in Phase 2. Until then the member sees the status in `GET /me/registration`.
