# Golden Path: End-to-End Flow

This file traces one person through flows 01–07 and shows which service owns each step. Solid arrows are sync HTTP calls. Dashed arrows are async events over Pub/Sub. The gateway sits in front of every app call and is left out of the diagrams for readability.

## A. Non-Member → Calon Member → Member Terverifikasi (flows 01–02, **Phase 1**)

Self-service registration with an Admin review. Details are in [member-service](./services/member-service.md) and [Phase 1](../roadmap/phase-1-registration.md).

```mermaid
sequenceDiagram
  autonumber
  actor M as Non-Member / Calon Member (app)
  actor A as Admin CRM
  actor HL as Hub Lead
  participant ID as identity
  participant MEM as member

  M->>ID: POST /v1/auth/sign-up (phone + password, email optional)
  ID-->>M: session (role MEMBER)
  M->>MEM: POST /v1/me/registration
  MEM->>ID: link-profile
  Note over MEM: profile BELUM_LENGKAP (Calon Member)
  M->>MEM: PUT /me/registration/sections/* · emergency contacts · ID document
  M->>MEM: POST /me/registration/consents (versioned) + rights & obligations
  M->>MEM: POST /me/registration/submit (Idempotency-Key)
  MEM->>MEM: duplicate detection → MENUNGGU_REVIEW (locked), review due +2 business days
  A->>MEM: GET /registrations?status=MENUNGGU_REVIEW → claim
  A->>MEM: contact log (call/WA, phone confirmed) · teach-back
  alt possible duplicate
    HL->>MEM: POST /duplicate-candidates/:id/resolve
  end
  alt needs fixes
    A->>MEM: POST /registrations/:id/request-fixes (notes per section)
    MEM-->>M: PERLU_PERBAIKAN → member edits flagged sections → resubmit
  end
  A->>MEM: POST /registrations/:id/approve
  MEM->>MEM: tx: issue nomor_member (new person only) → TERVERIFIKASI + outbox
  M->>MEM: GET /me/profile (Member ID)
  Note over MEM: member.verified.v1 → Phase 2 (screening, membership)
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
