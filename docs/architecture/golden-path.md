# Golden Path: End-to-End Flow

This file traces one person through the flows the code supports today and shows which module owns each step. Every arrow is a sync HTTP call: member-service modules share one database, so one module's change reaches the next in the same transaction, not through an event. The gateway sits in front of every app call and is left out of the diagrams for readability. Section F lists the flows that are still planned. The `notifikasi` notes are the one async hop: member-service hands them to notification-service through `notification.requested.v1` after commit.

## A. Non-Member → Calon Member → Member Terverifikasi (flows 01–02)

Details are in [member-service](./services/member-service.md) and [Phase 1](../roadmap/phase-1-registration.md).

```mermaid
sequenceDiagram
  autonumber
  actor M as Non-Member / Calon Member (app)
  actor A as Admin hub (ADMIN_CRM / HUB_LEAD)
  participant ID as identity
  participant MEM as member-service

  Note over M: onboarding: name → DOB → sex → hub → phone (+ email) → password
  M->>ID: POST /v1/auth/sign-up
  ID-->>M: session (role MEMBER)
  M->>MEM: POST /v1/me/registration {fullName, birthDate, sex, hubId}
  MEM->>ID: GET /internal/users/:id (copy phone)
  Note over MEM: registration: profil_member MENUNGGU_VERIFIKASI
  M->>MEM: POST /v1/me/registration/documents/upload-url → PUT to GCS → /confirm (KTP, video)
  A->>MEM: GET /v1/registrations?status=MENUNGGU_VERIFIKASI
  alt reject
    A->>MEM: POST /v1/registrations/:id/reject {reason}
    Note over MEM: DITOLAK + alasan_penolakan (account stays active)
    M->>MEM: POST /v1/me/registration/reapply
  else verify
    A->>MEM: POST /v1/registrations/:id/verify
    MEM->>MEM: tx: advisory lock → nomor_member → TERVERIFIKASI<br/>+ skrining_awal MENUNGGU_SKRINING (due +2 business days)
  end
```

## B. Skrining awal (flow 03)

```mermaid
sequenceDiagram
  autonumber
  actor M as Member (app)
  actor A as Admin hub
  actor D as Doctor
  participant MEM as member-service

  M->>MEM: PUT /v1/me/screening/health-info
  M->>MEM: GET /v1/me/screening/visit-options → PUT /v1/me/screening/visit
  Note over MEM: schedules: jadwal_member SKRINING TERJADWAL
  opt Admin books or moves the visit
    A->>MEM: POST /v1/schedules · PATCH /v1/schedules/:id
  end
  D->>MEM: GET /v1/screenings?status=MENUNGGU_SKRINING (earliest due first)
  D->>MEM: POST /v1/screenings/:id/decision {healthStatus HIJAU | KUNING | MERAH, directive, notes}
  Note over MEM: screening: skrining_awal SELESAI
```

## C. Agreements → program order → coach choice (flows 05–06)

```mermaid
sequenceDiagram
  autonumber
  actor M as Member (app)
  actor D as Doctor
  participant MEM as member-service

  M->>MEM: POST /v1/me/agreements (one decision per document, in order)
  Note over MEM: agreements → program: program_member MENUNGGU_PROGRAM<br/>+ notifikasi ORDER_PROGRAM to the hub's doctors
  D->>MEM: POST /v1/programs/:id/versions (versi_program N)
  Note over MEM: MENUNGGU_PERSETUJUAN
  M->>MEM: POST /v1/me/program/decision
  alt DITOLAK
    Note over MEM: PERLU_REVISI → the doctor submits a new version
  else DISETUJUI
    Note over MEM: PILIH_COACH
    M->>MEM: GET /v1/me/program/coaches → PUT /v1/me/program/coach
    Note over MEM: MENUNGGU_JADWAL, coach copied to the active periode_membership
  end
```

## D. Package → invoice → payment → membership (flow 04)

A verified member can buy a package at any point after verification; the program cannot start until the membership is active.

```mermaid
sequenceDiagram
  autonumber
  actor M as Member (app)
  actor A as Admin hub
  participant MEM as member-service
  participant MT as Midtrans

  M->>MEM: GET /v1/packages → POST /v1/me/invoices {packageId, period}
  Note over MEM: invoices: tagihan MENUNGGU_PEMBAYARAN (INV-{HUB}-{YYMM}-{SEQ5})
  opt pay online (ADR-003)
    M->>MEM: POST /v1/me/invoices/:id/payments → open Snap redirectUrl
    MT->>MEM: POST /v1/payments/midtrans/notification (signed)
    MEM->>MT: GET /v2/{order_id}/status (source of truth)
    MEM->>MEM: tx: tagihan LUNAS (MIDTRANS) → periode_membership + paspor_sehat
    M->>MEM: POST /v1/me/invoices/:id/payments/sync when Snap closes
  end
  Note over M,MEM: fallback: bank transfer and proof upload
  M->>MEM: POST /v1/me/invoices/:id/proofs/upload-url → PUT to GCS → /confirm
  Note over MEM: tagihan MENUNGGU_VERIFIKASI, bukti_pembayaran MENUNGGU_VERIFIKASI
  A->>MEM: GET /v1/invoices?status=MENUNGGU_VERIFIKASI
  alt reject proof
    A->>MEM: POST /v1/invoices/:id/reject-proof {reason}
    Note over MEM: bukti DITOLAK, tagihan back to MENUNGGU_PEMBAYARAN
  else verify
    A->>MEM: POST /v1/invoices/:id/verify
    MEM->>MEM: tx: tagihan LUNAS → membership: periode_membership (mulai–berakhir)<br/>+ passport: paspor_sehat
    Note over MEM: program already MENUNGGU_JADWAL → notifikasi PERLU_JADWAL_PELAKSANAAN to Admin hub
  end
  M->>MEM: PUT /v1/me/passport-data · POST /v1/me/onboarding
```

## E. Baseline, program start and community (flows 05–06)

```mermaid
sequenceDiagram
  autonumber
  actor M as Member (app)
  actor C as Health Coach
  actor A as Admin hub
  participant MEM as member-service

  C->>MEM: GET /v1/schedules/pending-baseline
  C->>MEM: PUT /v1/members/:id/baseline/:domain (8 domains)
  C->>MEM: POST /v1/members/:id/baseline/:domain/validate
  M->>MEM: GET /v1/me/baseline
  M->>MEM: GET /v1/me/coaching/options → PUT /v1/me/coaching/session
  A->>MEM: POST /v1/programs/:id/implementation {12-week period}
  Note over MEM: needs MENUNGGU_JADWAL + an active membership → BERJALAN
  A->>MEM: POST /v1/community-events (+ images) · PATCH · /cancel
  Note over MEM: community: enrols every member whose BERJALAN program covers the session date<br/>+ notifikasi SESI_KOMUNITAS
  M->>MEM: GET /v1/me/community-events
  C->>MEM: PUT /v1/community-events/:id/attendance (HADIR / TIDAK_HADIR / IZIN)
```

## F. Planned, not built

Each lands in a member-service module and keeps its target design in [`modules/`](./modules/):

- **Daily Paspor Sehat entries, review and M3 compliance**: [passport](./modules/passport.md).
- **Weekly tasks, evidence, coach review, evaluation and closure**: [program](./modules/program.md).
- **Full clinical screening** (exam form, versioned H/K/M decisions, referrals, restrictions): [screening](./modules/screening.md).
- **Member sign-up for community sessions with capacity**: [community](./modules/community.md). Today members with a running program are enrolled automatically and staff record attendance.
- **Member 360°, action center, exports and the audit view**: [reporting](./modules/reporting.md).
- **Follow-up tasks** (tindak lanjut): a `tasks` module, see [README §5](./README.md#planned-not-built).
- **Notification preferences, reminders and receipts**: [notification-service](./services/notification-service.md).

## Status independence: example

Each column is owned by one module, and none of them is derived from another.

| Moment                         | registration (`status_registrasi`) | screening (`status_skrining` / `status_kesehatan`) | invoice (`status_tagihan`) | membership (`periode_membership`)    | program (`status_program`) |
| ------------------------------ | ---------------------------------- | -------------------------------------------------- | -------------------------- | ------------------------------------ | -------------------------- |
| Registered, waiting for review | MENUNGGU_VERIFIKASI                | —                                                  | —                          | —                                    | —                          |
| Verified, Member ID issued     | TERVERIFIKASI                      | MENUNGGU_SKRINING                                  | —                          | —                                    | —                          |
| Doctor decides KUNING          | TERVERIFIKASI                      | SELESAI / KUNING                                   | —                          | —                                    | —                          |
| Agreements signed              | TERVERIFIKASI                      | SELESAI / KUNING                                   | —                          | —                                    | MENUNGGU_PROGRAM           |
| Proof uploaded, coach chosen   | TERVERIFIKASI                      | SELESAI / KUNING                                   | MENUNGGU_VERIFIKASI        | —                                    | MENUNGGU_JADWAL            |
| Proof verified                 | TERVERIFIKASI                      | SELESAI / KUNING                                   | LUNAS                      | active (today in `mulai`–`berakhir`) | MENUNGGU_JADWAL            |
| Program scheduled by Admin hub | TERVERIFIKASI                      | SELESAI / KUNING                                   | LUNAS                      | active                               | BERJALAN                   |
