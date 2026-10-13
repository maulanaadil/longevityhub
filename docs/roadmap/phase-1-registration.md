# Phase 1: Registration (Non-Member → Calon Member → Member Terverifikasi → skrining awal)

|              |                                                                                                                                                                                                                                                                                                                                                                    |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Window**   | W1–W2 · Mon 12 Oct – Fri 23 Oct 2026 (10 working days)                                                                                                                                                                                                                                                                                                             |
| **Goal**     | A Non-Member **signs up in the app** with a short onboarding and becomes a **Calon Member**. The **Admin hub verifies** them: the person becomes a **Member Terverifikasi** with a Member ID, and the **first screening** opens automatically. A **Doctor** records the eligibility decision. Phase 1 ends at "Terverifikasi + Member ID + skrining awal decided"  |
| **Services** | `gateway`, `identity-service`, `member-service` (registration + first screening), `apps/mobile`                                                                                                                                                                                                                                                                    |
| **Specs**    | [identity-service](../architecture/services/identity-service.md) · [member-service](../architecture/services/member-service.md) · [cross-cutting](../architecture/cross-cutting.md) · [glossary](../architecture/glossary.md) · [golden path A](../architecture/golden-path.md#a-non-member--calon-member--member-terverifikasi--skrining-awal-flows-0103-phase-1) |
| **SRS**      | M2-R01 (one profile, one Member ID) · M2.3 (registration ≠ membership) · X-R01, X-R03, X-R07 · NF-04, NF-05                                                                                                                                                                                                                                                        |

The PO found the earlier multi-section registration (sections, emergency contacts, documents, consents, duplicate review, fix rounds) too heavy for Phase 1. This page describes the **simplified scope** that follows the PO procedure (prosedur langkah 1–5).

## Flow

| #   | Who                                                  | What happens                                                                                                                                                                                                                                                       |
| --- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Non-Member (app)                                     | Onboarding, one question per screen: nama lengkap → tanggal lahir → jenis kelamin → hub → nomor HP (+ email opsional) → kata sandi. The app calls `POST /v1/auth/sign-up` (identity), then `POST /v1/me/registration` `{fullName, birthDate, sex, hubId}` (member) |
| 2   | system                                               | Profile `MENUNGGU_VERIFIKASI` (Calon Member). The phone is copied from the identity account through the internal API                                                                                                                                               |
| 3   | Admin hub (`ADMIN_CRM` or `HUB_LEAD`, own hubs only) | Opens the verification queue and either **verifies** or **rejects** with a reason                                                                                                                                                                                  |
| 4   | system (on verify)                                   | `TERVERIFIKASI`, Member ID `LH-{KODEHUB}-{YYMM}-{SEQ5}`, and a `skrining_awal` row `MENUNGGU_SKRINING` with `tenggat` = 2 business days (hub timezone)                                                                                                             |
| 5   | Doctor (`DOKTER`; `HUB_LEAD` can view)               | Screening queue (earliest due first, `overdue` flag) → result form (since Phase 2 step A: member health info first, then `HIJAU` / `KUNING` / `MERAH` + arahan, see [phase-2-membership.md](./phase-2-membership.md)). Screening → `SELESAI`                       |

A rejected member (`DITOLAK`) keeps their account so they can read `alasan_penolakan` in the app.

## Scope

**In:** public member sign-up · Ro-style onboarding in the Expo app · Calon Member profile (name, date of birth, sex, hub, phone) · Admin hub verification queue, verify, reject · Member ID · first screening opened on verify with a 2-business-day due date · doctor decision (once) · staff accounts with TOTP MFA, roles, hubs · hub isolation · append-only audit log · gateway end-to-end test; the app is tested manually.

**Out (deferred):**

| Item                                                                                               | Moves to                      |
| -------------------------------------------------------------------------------------------------- | ----------------------------- |
| Emergency contacts, address, community origin, communication preferences                           | Phase 2 (activation data)     |
| Identity number (KTP/NIK) + document upload, encryption/HMAC                                       | Phase 2, after PO policy      |
| Versioned consents, rights & obligations, teach-back, orientation                                  | Phase 2–3 (before activation) |
| Duplicate detection and review                                                                     | Phase 2 (before bulk import)  |
| Correction requests, fix rounds, draft archiving                                                   | later, if the PO needs them   |
| Full clinical screening (H/K/M, exam form, referrals, versions) and a separate `screening-service` | Phase 2                       |
| Packages, invoices, payments, **Membership Aktif**                                                 | Phase 2                       |
| Member-service events, push/email/WA notifications, OTP                                            | Phase 2                       |
| Bulk import (X-R06)                                                                                | Phase 6                       |

## Endpoints (through the gateway)

| Method | Path                                    | Who                 | Result                                                                                                |
| ------ | --------------------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------- |
| POST   | `/v1/auth/sign-up`                      | public              | account with role `MEMBER` (identity)                                                                 |
| POST   | `/v1/me/registration`                   | MEMBER              | `201` ProfileView `MENUNGGU_VERIFIKASI`. A second call → `409 REGISTRATION_ALREADY_EXISTS`            |
| GET    | `/v1/me/registration`                   | MEMBER              | ProfileView (status, Member ID, `alasan_penolakan`, screening) or `404 REGISTRATION_NOT_FOUND`        |
| GET    | `/v1/me`                                | any                 | identity user + registration summary (gateway)                                                        |
| GET    | `/v1/registrations?status=`             | ADMIN_CRM, HUB_LEAD | verification queue of the actor's hubs, oldest first                                                  |
| GET    | `/v1/registrations/{profileId}`         | ADMIN_CRM, HUB_LEAD | ProfileView                                                                                           |
| POST   | `/v1/registrations/{profileId}/verify`  | ADMIN_CRM, HUB_LEAD | `TERVERIFIKASI` + Member ID + screening. Idempotent. Own registration → `403 SELF_APPROVAL_FORBIDDEN` |
| POST   | `/v1/registrations/{profileId}/reject`  | ADMIN_CRM, HUB_LEAD | `{reason}` → `DITOLAK`                                                                                |
| GET    | `/v1/screenings?status=`                | DOKTER              | `MENUNGGU_SKRINING` (earliest `tenggat` first, `overdue`) or `SELESAI`                                |
| GET    | `/v1/screenings/{screeningId}`          | DOKTER              | screening + profile                                                                                   |
| POST   | `/v1/screenings/{screeningId}/decision` | DOKTER              | `{decision, healthNotes, reason, restrictions?}` → `SELESAI`. A second decision → `409`               |

Other hubs' data returns `404` (`REGISTRATION_NOT_FOUND` / `SCREENING_NOT_FOUND`) so existence does not leak.

## Data model (`member_db`)

| Table           | Purpose                                                                                                                                  |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `profil_member` | Calon Member / Member profile: `status`, `nomor_member`, `nama_lengkap`, `tanggal_lahir`, `jenis_kelamin`, `telepon`, `alasan_penolakan` |
| `skrining_awal` | first screening, one per profile: `status`, `tenggat`, member health info, result form (`status_kesehatan`, `arahan`, …), `dokter_id`    |
| `hub_ref`       | copy of identity-service hubs                                                                                                            |
| `log_audit`     | append-only audit                                                                                                                        |

Columns and values: [member-service](../architecture/services/member-service.md#owned-tables) and [glossary](../architecture/glossary.md).

---

## Track 0: Decisions needed from PO / Management (due Wed 14 Oct)

Defaults are in place until decided. Changing them needs config, not code.

| ID     | Decision                                                                          | Default until decided                                                      | Owner           |
| ------ | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | --------------- |
| P1-D01 | Pilot hubs: code, name, city, timezone                                            | `JKT01` (WIB), `DPS01` (WITA)                                              | Management      |
| P1-D02 | Staff per role for UAT (synthetic in staging)                                     | 1 user per staff role per hub                                              | Management      |
| P1-D06 | Member ID format                                                                  | `LH-{KODEHUB}-{YYMM}-{SEQ5}`                                               | Management      |
| P1-D07 | Verification: ADMIN_CRM alone, or a second approver (HUB_LEAD)?                   | ADMIN_CRM or HUB_LEAD alone                                                | Operations      |
| P1-D08 | Phone OTP at sign-up (WhatsApp/SMS, outside budget)?                              | no OTP; the Admin hub checks the person before verifying                   | Management / IT |
| P1-D09 | First-screening SLA and business-day calendar                                     | 2 business days, closing hour 17:00 hub time, holidays from env `HOLIDAYS` | Operations      |
| P1-D11 | GCP billing account, staging project, GitHub org access, region `asia-southeast2` | — (**blocks staging**)                                                     | IT / Management |

P1-D03 (identity policy), P1-D04 (requirement list), P1-D05 (consent texts) and P1-D10 (referral sources, draft archiving) are no longer needed in Phase 1. They come back with the deferred items above.

## Tests

- **member-service** (`services/member-service/test`, Testcontainers Postgres, 11 tests): onboarding creates one Calon Member per account; `404` before onboarding; validation + unknown hub; verify issues the Member ID and opens a screening due in 2 business days; concurrent verifies → exactly one Member ID and one screening; reject with reason + audit; doctor decides once; only `DOKTER` decides (`HUB_LEAD` may view); hub isolation; self-verification forbidden; Member ID format.
- **gateway** (`apps/gateway/test/e2e.test.ts`): golden path sign-up → onboarding → admin verify → doctor decision → `/v1/me`, plus MFA-pending block, `/internal/*` hidden, merged OpenAPI, sign-up rate limit.
- **identity-service** (`services/identity-service/test`): sign-up, duplicate phone, password policy, lockout, refresh rotation, staff invitation + mandatory TOTP, grant limits, token-version revocation, hubs, audit.
- **mobile**: manual test script in `apps/mobile/README.md` (onboarding → Admin verification → Dokter decision → member sees the result).

## Implementation status

_Updated 13 Oct 2026._ The simplified Phase 1 is built: backend, gateway and the Expo app (development build, Metro `:8090`).

| Area             | Where                                     | Status                                                                                                            |
| ---------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Shared packages  | `packages/{contracts,service-kit,events}` | done. `packages/storage` was removed                                                                              |
| identity-service | `services/identity-service`               | done. No longer consumes member events and no longer links `profil_member_id` from events (`EVENT_TRANSPORT=log`) |
| member-service   | `services/member-service`                 | done. No events, no outbox; hubs copied from `/internal/hubs` at startup and re-synced on an unknown hub          |
| gateway          | `apps/gateway`                            | done. Routes `/v1/me/registration`, `/v1/registrations`, `/v1/screenings` to member-service                       |
| Mobile app       | `apps/mobile`                             | done. Onboarding, member home, Verifikasi tab (Admin hub), Skrining tab (Doctor)                                  |
| Live demo        | `apps/gateway/scripts/demo-phase1.ts`     | sign-up → onboarding → verify → Member ID → screening decision                                                    |
| Delivery         | `Dockerfile`, `.github/workflows/ci.yml`  | one Dockerfile for all services. CI not yet run on GitHub. GCP staging and CD are blocked by P1-D11               |

Still open: GCP staging + CD (P1-D11), alerting (needs Cloud Monitoring), PO demo + UAT sign-off, and the Track 0 decisions.

**Deliberate simplifications** (to avoid over-engineering; each can be added later without rewriting data):

- The first screening lives **inside member-service** (`skrining_awal`). It moves to [screening-service](../architecture/services/screening-service.md) when the full clinical flow arrives.
- No member events. Phase 2 consumers will need `member.verified.v1` (via an outbox) or a snapshot endpoint.
- The Member ID sequence is `max(existing) + 1` per hub-month under a Postgres advisory transaction lock, with a unique index. No counter table.

## Definition of done (Phase 1)

- [ ] Demo on **staging**: sign-up in the app → Admin hub verifies → Member ID → Doctor decides the first screening.
- [ ] Tests above green in CI. UAT log recorded.
- [x] No duplicate Member ID or screening under concurrency (integration test).
- [x] Every Phase 1 table/column/status is in the [glossary](../architecture/glossary.md).
- [x] Audit for every state change (`registration.created`, `registration.verified`, `registration.rejected`, `screening.decided`).
- [ ] Open decisions (Track 0) closed or tracked with an owner and date.

## Handover to Phase 2

Phase 2 adds membership (package, invoice, payment, activation) on top of `TERVERIFIKASI` + `skrining_awal.keputusan`, and brings back the deferred registration data (emergency contacts, identity document, consents) as **activation** requirements. Before another service needs member data, member-service gets an outbox and publishes `member.verified.v1` / `screening.decided.v1`, or the screening moves to its own service.
