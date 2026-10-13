# Golden Path: End-to-End Flow

This file traces one person through flows 01–07 and shows which service owns each step. Solid arrows are sync HTTP calls. Dashed arrows are async events over Pub/Sub. The gateway sits in front of every app call and is left out of the diagrams for readability.

## A. Non-Member → Calon Member → Member Terverifikasi → skrining awal (flows 01–03, **Phase 1**)

Short onboarding, Admin hub verification and the first screening. Details are in [member-service](./services/member-service.md) and [Phase 1](../roadmap/phase-1-registration.md). member-service has no events yet, so this flow is sync only.

```mermaid
sequenceDiagram
  autonumber
  actor M as Non-Member / Calon Member (app)
  actor A as Admin hub (ADMIN_CRM / HUB_LEAD)
  actor D as Doctor
  participant ID as identity
  participant MEM as member

  Note over M: onboarding: name → DOB → sex → hub → phone (+ email) → password
  M->>ID: POST /v1/auth/sign-up
  ID-->>M: session (role MEMBER)
  M->>MEM: POST /v1/me/registration {fullName, birthDate, sex, hubId}
  MEM->>ID: GET /internal/users/:id (copy phone)
  Note over MEM: profil_member MENUNGGU_VERIFIKASI (Calon Member)
  A->>MEM: GET /v1/registrations?status=MENUNGGU_VERIFIKASI
  alt reject
    A->>MEM: POST /v1/registrations/:id/reject {reason}
    Note over MEM: DITOLAK + alasan_penolakan (account stays active)
  else verify
    A->>MEM: POST /v1/registrations/:id/verify
    MEM->>MEM: tx: advisory lock → nomor_member → TERVERIFIKASI<br/>+ skrining_awal MENUNGGU_SKRINING (tenggat +2 business days)
  end
  D->>MEM: GET /v1/screenings?status=MENUNGGU_SKRINING (earliest due first)
  D->>MEM: POST /v1/screenings/:id/decision {LAYAK | LAYAK_BERSYARAT | DITUNDA | DIRUJUK}
  Note over MEM: skrining_awal SELESAI
  M->>MEM: GET /v1/me/registration (status, Member ID, screening)
```

## B. Screening → Membership → Payment → Activation (flows 03–04, W2–W4)

```mermaid
sequenceDiagram
  autonumber
  actor D as Doctor
  actor M as Member (app)
  actor HA as Hub Admin
  actor F as Finance
  participant SCR as screening
  participant MS as membership
  participant NOT as notification

  D->>SCR: GET /screenings/queue
  D->>SCR: PUT /screenings/:id/exam
  D->>SCR: POST /screenings/:id/decision {KUNING, restrictions, monitoring}
  SCR--)MS: screening.decided (status, restrictionCodes) → projection
  SCR--)NOT: screening.decided → member: "result available"
  HA->>MS: POST /memberships {package, hub, period}
  MS--)NOT: invoice.issued → member
  M->>MS: POST /invoices/:id/payments (proof via signed URL)
  MS--)NOT: payment.submitted → Finance queue
  F->>MS: POST /payments/:id/verify {APPROVED}
  MS->>MS: invoice PAID → evaluate gates (registration ✓, paid ✓, clinical policy ✓)
  MS--)NOT: membership.activated
  Note over MS: If clinical = MERAH or invoice not PAID,<br/>the period stays PENDING_ACTIVATION and lists the unmet gates
```

## C. Paspor Sehat → Readiness → Program start (flows 05–06, W3–W5)

```mermaid
sequenceDiagram
  autonumber
  actor C as Coach / Hub Admin
  actor M as Member (app)
  participant MS as membership
  participant PASS as passport
  participant PROG as program

  MS--)PASS: membership.activated → projection
  MS--)PROG: membership.activated → projection
  C->>PASS: POST /passports (DRAFT)
  C->>PASS: PUT baseline per domain, PUT targets (≤3)
  M->>PASS: POST /consents (accept)
  C->>PASS: confirm teach-back, POST /readiness
  C->>PASS: POST /passports/:id/issue
  PASS->>PASS: check prerequisites (registration, membership ACTIVE, clinical ≠ MERAH, baseline, targets, consent, readiness)
  PASS--)PROG: passport.issued + passport.readiness_confirmed
  C->>PROG: POST /enrollments (coach) → POST /plans (v1)
  C->>PROG: POST /enrollments/:id/start
  PROG->>PROG: start gate (membership, passport ISSUED, readiness, clinical, plan, coach)
  PROG--)PROG: program.started → materialize week-1 tasks
```

## D. Weekly loop (flow 06, W4–W7)

```mermaid
sequenceDiagram
  autonumber
  actor M as Member (app)
  actor C as Coach
  participant PASS as passport
  participant PROG as program
  participant COMM as community
  participant REP as reporting
  participant SCH as Cloud Scheduler

  loop every day
    M->>PASS: PUT /entries/2026-11-10 (draft, autosave)
    M->>PASS: POST /entries/2026-11-10/submit (first_complete_at)
    SCH->>PASS: /internal/jobs/entry-reminders → passport.entry_missing
    SCH->>PROG: /internal/jobs/materialize-tasks (DUE / MISSED)
    M->>PROG: POST /tasks/:id/evidence
  end
  M->>COMM: POST /community/events/:id/registrations (capacity-safe)
  C->>COMM: PUT /community/events/:id/attendance (H/A)
  loop every week
    C->>PASS: POST /entries/:id/review
    C->>PROG: POST /reviews/:enrollmentId/weeks/:week
    SCH->>PASS: compliance-recompute → compliance.snapshot_updated
    SCH->>COMM: weekly-summary → community.participation_summarized
  end
  PASS--)REP: entries, compliance
  PROG--)REP: tasks, reviews
  COMM--)REP: registrations, attendance
  Note over REP: Member 360° and action center update (eventually consistent)
```

## E. Evaluation & closure (flow 07, W7)

```mermaid
sequenceDiagram
  autonumber
  actor C as Coach
  actor D as Doctor
  participant PROG as program
  participant SCR as screening
  participant PASS as passport
  participant REP as reporting

  PROG->>PROG: week 12 ends → EVALUATION (week-rollover job)
  C->>REP: GET compliance summary (M3 + M5 + M4)
  C->>SCR: POST /screenings (reassessment request), if needed
  D->>SCR: POST /screenings/:id/decision (new version)
  C->>PROG: POST /enrollments/:id/evaluation {outcomes, recommendations}
  PROG--)PASS: program.completed → passport CLOSED (or renewed for next cycle)
  PROG--)REP: program.completed → Member 360° updated
```

## Status independence: example

| Moment                             | registration    | clinical         | membership         | program   |
| ---------------------------------- | --------------- | ---------------- | ------------------ | --------- |
| Signed up (Calon Member)           | BELUM_LENGKAP   | —                | —                  | —         |
| Submitted, waiting for review      | MENUNGGU_REVIEW | —                | —                  | —         |
| Verified, Member ID issued         | TERVERIFIKASI   | BELUM_DISKRINING | —                  | —         |
| Doctor says MERAH, invoice paid    | TERVERIFIKASI   | MERAH            | TIDAK_AKTIF        | —         |
| Doctor re-assesses → KUNING        | TERVERIFIKASI   | KUNING           | AKTIF              | —         |
| Passport issued, enrolled          | TERVERIFIKASI   | KUNING           | AKTIF              | PERSIAPAN |
| Program started                    | TERVERIFIKASI   | KUNING           | AKTIF              | BERJALAN  |
| Membership paused                  | TERVERIFIKASI   | KUNING           | TIDAK_AKTIF (JEDA) | JEDA      |
| 12 weeks done, monthly still valid | TERVERIFIKASI   | KUNING           | AKTIF (SRS M2-T05) | SELESAI   |
