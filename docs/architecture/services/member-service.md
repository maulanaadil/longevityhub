# member-service

|                     |                                                                                                                                               |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| **Bounded context** | Registration: Non-Member → **Calon Member** → **Member Terverifikasi** (Member ID), plus the **first screening** (`skrining_awal`) in Phase 1 |
| **Location**        | `services/member-service`                                                                                                                     |
| **Database**        | `member_db` (domain tables in Bahasa Indonesia, see [cross-cutting §7](../cross-cutting.md#7-language--naming-convention))                    |
| **Owned status**    | **`status_registrasi`**: `MENUNGGU_VERIFIKASI` · `TERVERIFIKASI` · `DITOLAK` · **`status_skrining`**: `MENUNGGU_SKRINING` · `SELESAI`         |
| **SRS**             | M2-R01 (one profile, one Member ID) · M2.3 (registration ≠ membership) · X-R01, X-R03, X-R07                                                  |
| **Phase**           | **Phase 1** (see [roadmap/phase-1-registration.md](../../roadmap/phase-1-registration.md))                                                    |

## Purpose

Owns the **person record**. A Non-Member signs up in the app through a short onboarding and becomes a **Calon Member**. An **Admin hub** (`ADMIN_CRM` or `HUB_LEAD`) verifies or rejects them. Verification issues a unique **Member ID** and opens the **first screening**, which a **Doctor** decides.

**Registration is not membership** (SRS M2.3). Package, payment and **Membership Aktif** belong to Phase 2.

The first screening lives here for now to avoid a new service in Phase 1. It moves to [screening-service](./screening-service.md) when the full clinical flow (H/K/M, exam, referrals) is built.

## Workflow

```mermaid
flowchart TD
  A["Non-Member: onboarding in the app<br/>name → DOB → sex → hub → phone (+ email) → password"] --> B["POST /v1/auth/sign-up (identity)<br/>POST /v1/me/registration (member)"]
  B --> C["profil_member MENUNGGU_VERIFIKASI<br/>(Calon Member)"]
  C --> D{"Admin hub"}
  D -- "Reject (reason)" --> E["DITOLAK + alasan_penolakan<br/>(account stays active, member sees the reason)"]
  D -- "Verify" --> F["TERVERIFIKASI + nomor_member<br/>skrining_awal MENUNGGU_SKRINING, tenggat +2 business days"]
  F --> G["Member: informasi kesehatan awal → Doctor: HIJAU · KUNING · MERAH + arahan"]
  G --> H["skrining_awal SELESAI"]
```

## State machines

```mermaid
stateDiagram-v2
  state "profil_member.status" as P {
    [*] --> MENUNGGU_VERIFIKASI: onboarding submitted
    MENUNGGU_VERIFIKASI --> TERVERIFIKASI: verify → Member ID + skrining_awal
    MENUNGGU_VERIFIKASI --> DITOLAK: reject (reason)
  }
  state "skrining_awal.status" as S {
    [*] --> MENUNGGU_SKRINING: opened on verify
    MENUNGGU_SKRINING --> SELESAI: doctor decision (once)
  }
```

| Status                | Who is the person | Meaning                                                                    |
| --------------------- | ----------------- | -------------------------------------------------------------------------- |
| _(no profile)_        | Non-Member        | No account, or onboarding data not sent yet (`404 REGISTRATION_NOT_FOUND`) |
| `MENUNGGU_VERIFIKASI` | Calon Member      | Onboarding sent, waiting for the Admin hub                                 |
| `TERVERIFIKASI`       | **Member**        | Verified, Member ID issued, first screening opened                         |
| `DITOLAK`             | —                 | Rejected with `alasan_penolakan`. The account is **not** deactivated       |

## Owned tables

| Table (DB)              | Code name                    | Columns                                                                                                                                                                                                                                                                                                                                                                                                            | Constraints / notes                                                                          |
| ----------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| `profil_member`         | `profiles`                   | `id`, `user_id`, `hub_id`, `status` (`status_registrasi`), `nomor_member`, `nama_lengkap`, `tanggal_lahir`, `jenis_kelamin`, `telepon`, `diverifikasi_pada`, `diverifikasi_oleh`, `alasan_penolakan`, `dibuat_pada`, `diperbarui_pada`                                                                                                                                                                             | `unique(user_id)`, `unique(nomor_member)` (never reused), index (`status`, `hub_id`)         |
| `persetujuan_member`    | `agreements`                 | `profil_id`, `jenis` (`jenis_persetujuan`), `versi_dokumen`, `disetujui`, `butir_disetujui`, `catatan`, `diputuskan_pada` — append-only (trigger)                                                                                                                                                                                                                                                                  | index (`profil_id`, `jenis`)                                                                 |
| `paket` / `harga_paket` | `packages` / `packagePrices` | catalogue for every hub; one price per `periode_tagihan` (`BULANAN`, `TAHUNAN`), `harga` in rupiah, `diskon_persen`                                                                                                                                                                                                                                                                                                | `unique(kode)`, `unique(paket_id, periode)`                                                  |
| `skrining_awal`         | `screenings`                 | `id`, `profil_id` (FK), `hub_id`, `status` (`status_skrining`), `tenggat`, member health info (`keluhan_tujuan`, `riwayat_kesehatan`, `obat_suplemen_alergi`, `keterbatasan_aktivitas`, `tanda_bahaya`, `diisi_member_pada`), result form (`pemeriksaan_hasil`, `pertimbangan_klinis`, `status_kesehatan`, `arahan`, `catatan_arahan`, `lokasi`), `dokter_id`, `diputuskan_pada`, `dibuat_pada`, `diperbarui_pada` | `unique(profil_id)` (one first screening per profile), index (`status`, `hub_id`, `tenggat`) |
| `hub_ref`               | `hubRefs`                    | `hub_id`, `kode`, `nama`, `zona_waktu`, `status`, `diperbarui_pada`                                                                                                                                                                                                                                                                                                                                                | copy of identity-service hubs                                                                |
| `log_audit`             | `auditLog`                   | see [cross-cutting §4](../cross-cutting.md#4-audit)                                                                                                                                                                                                                                                                                                                                                                | append-only (DB trigger)                                                                     |

No `versi`, `dibuat_oleh` or `diperbarui_oleh` columns: status changes are guarded by row locks and recorded in `log_audit`. No `outbox`, `processed_events` or `idempotency_keys` tables.

## API

Base path through the gateway is `/v1`.

| Method              | Path                                    | Roles                                          | Notes                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------- | --------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST                | `/me/registration`                      | MEMBER                                         | `{fullName, birthDate, sex, hubId}` → `201` ProfileView `MENUNGGU_VERIFIKASI`. Phone copied from the identity account. Second call → `409 REGISTRATION_ALREADY_EXISTS`. Inactive/unknown hub → `404 HUB_NOT_FOUND`                                                                                                                                                                                                              |
| PUT                 | `/me/screening/health-info`             | MEMBER                                         | `{complaintsGoals, medicalHistory, medicationsAllergies, activityLimitations, redFlags[]}`; editable while `MENUNGGU_SKRINING`                                                                                                                                                                                                                                                                                                  |
| GET                 | `/me/registration`                      | MEMBER                                         | ProfileView (status, Member ID, `rejectionReason`, `screening`) or `404 REGISTRATION_NOT_FOUND`                                                                                                                                                                                                                                                                                                                                 |
| GET                 | `/registrations?status=&cursor=&limit=` | ADMIN_CRM, HUB_LEAD, SUPER_ADMIN_IT (all hubs) | queue of the actor's hubs. Default `MENUNGGU_VERIFIKASI`, oldest first                                                                                                                                                                                                                                                                                                                                                          |
| GET                 | `/registrations/{profileId}`            | ADMIN_CRM, HUB_LEAD, SUPER_ADMIN_IT (all hubs) | ProfileView                                                                                                                                                                                                                                                                                                                                                                                                                     |
| POST                | `/registrations/{profileId}/verify`     | ADMIN_CRM, HUB_LEAD, SUPER_ADMIN_IT (all hubs) | → `TERVERIFIKASI` + Member ID + `skrining_awal`. Idempotent (returns the same Member ID). Own registration → `403 SELF_APPROVAL_FORBIDDEN`                                                                                                                                                                                                                                                                                      |
| POST                | `/registrations/{profileId}/reject`     | ADMIN_CRM, HUB_LEAD, SUPER_ADMIN_IT (all hubs) | `{reason}` → `DITOLAK`. Only from `MENUNGGU_VERIFIKASI`, otherwise `409 INVALID_STATUS_TRANSITION`                                                                                                                                                                                                                                                                                                                              |
| GET                 | `/screenings?status=&cursor=&limit=`    | DOKTER                                         | default `MENUNGGU_SKRINING`, earliest `tenggat` first, with `overdue`. `SELESAI` sorted by decision time                                                                                                                                                                                                                                                                                                                        |
| GET                 | `/screenings/{screeningId}`             | DOKTER                                         | screening + profile                                                                                                                                                                                                                                                                                                                                                                                                             |
| POST                | `/screenings/{screeningId}/decision`    | DOKTER                                         | `{examination, clinicalAssessment, healthStatus, directive, directiveNotes?, location?}` → `SELESAI`; arahan must match the status, Kuning/Merah need notes; eligibility is derived. Before member health info → `409 HEALTH_INFO_REQUIRED`; second decision → `409 INVALID_STATUS_TRANSITION`                                                                                                                                  |
| POST                | `/me/agreements`                        | MEMBER                                         | `{decisions[4], notes?}` — one decision per document (`HAK_KEWAJIBAN`, `PRIVASI_DATA`, `KEIKUTSERTAAN_PROGRAM` required; `KANAL_KOMUNITAS` optional). Only after `LAYAK`/`LAYAK_BERSYARAT` (`409 NOT_ELIGIBLE`); required documents need every statement on the current version (`422 AGREEMENT_INCOMPLETE`, `409 AGREEMENT_OUTDATED`). Appends rows; ProfileView gains `agreements` (latest per type) and `agreementsComplete` |
| GET                 | `/packages?includeInactive=`            | any signed-in user                             | active packages with prices (`finalPrice` after discount); `includeInactive=true` only for SUPER_ADMIN_IT                                                                                                                                                                                                                                                                                                                       |
| GET                 | `/packages/{packageId}`                 | any signed-in user                             | inactive → `404` except for SUPER_ADMIN_IT                                                                                                                                                                                                                                                                                                                                                                                      |
| POST · PUT · DELETE | `/packages`, `/packages/{packageId}`    | SUPER_ADMIN_IT                                 | create / replace (incl. prices) / delete; duplicate code → `409 PACKAGE_CODE_TAKEN`                                                                                                                                                                                                                                                                                                                                             |

Error codes: `REGISTRATION_NOT_FOUND`, `REGISTRATION_ALREADY_EXISTS`, `INVALID_STATUS_TRANSITION`, `SELF_APPROVAL_FORBIDDEN`, `SCREENING_NOT_FOUND` (+ shared `HUB_NOT_FOUND`, `FORBIDDEN`, `VALIDATION_FAILED`).

## Business rules & invariants

- **Hub isolation** (X-R01): staff see only their own hubs. Another hub's profile or screening returns `404`, so existence does not leak.
- **Member ID** `LH-{KODEHUB}-{YYMM}-{SEQ5}` (P1-D06, period in hub time). Inside the verify transaction: `pg_advisory_xact_lock` on the hub-month prefix, then `max(nomor_member) + 1` for that prefix, with a unique index as backstop. No counter table. Concurrent verifies of one profile produce one Member ID and one screening (row lock on the profile + `unique(profil_id)`).
- **Self-verification** is forbidden: an admin cannot verify their own registration.
- **First screening SLA**: `tenggat` = verification time + `SCREENING_SLA_BUSINESS_DAYS` (default 2) business days in the hub timezone, closing hour `BUSINESS_CLOSING_HOUR` (17), holidays from env `HOLIDAYS`.
- **Only `DOKTER` decides**, once. `HUB_LEAD` can view. The system does not diagnose.
- **Reject keeps the account active** so the member can read the reason in the app.
- **Audit** (X-R03): `registration.created`, `registration.verified` (with Member ID and due date), `registration.rejected` (with reason), `screening.decided`, written in the same transaction as the change.

## Dependencies

- Sync to identity-service (internal auth): `GET /internal/hubs` at startup and again when an unknown hub is requested; `GET /internal/users/{id}` to copy the phone at onboarding (best effort).
- JWKS from identity-service for token verification.
- **No events** in Phase 1: member-service neither publishes nor consumes. identity-service does not link `profil_member_id` from member events any more.

## Later

- Outbox + `member.verified.v1` / `screening.decided.v1` when Phase 2 services need them.
- Move `skrining_awal` to screening-service with the full clinical model.
- Deferred registration data (emergency contacts, identity document, consents, duplicate checks, corrections): see [Phase 1 scope](../../roadmap/phase-1-registration.md#scope).
