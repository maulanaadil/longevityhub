# passport-service

> **As built:** not a separate service. The member-service `passport` module owns `paspor_sehat` (one per membership period, issued when its invoice is paid) and `baseline_paspor` (8 domains, versioned rows, `status_data_baseline`). Health Coaches and Doctors fill the baseline, the member's coach validates it, and the member reads it (`GET /v1/me/baseline`). Daily entries, targets, readiness and M3 compliance are **not built**. Routes and columns: [member-service](./member-service.md). The rest of this document is the target design.

|                     |                                                                                                             |
| ------------------- | ----------------------------------------------------------------------------------------------------------- |
| **Bounded context** | Paspor Sehat (health passport), readiness, daily entries & filling compliance                               |
| **Location**        | `services/passport-service`                                                                                 |
| **Database**        | `passport_db`                                                                                               |
| **Owned status**    | passport status, readiness status, entry status, compliance snapshots                                       |
| **Flow / SRS**      | 05 Paspor & Kesiapan Program, 06 daily passport · **M1** Pengisian Paspor Sehat, **M3** Kepatuhan Pengisian |
| **Build weeks**     | W3–W4 (passport, baseline, consent, entries), W5–W6 (M3 compliance), W7 (hardening)                         |

## Purpose

Holds the member's **Paspor Sehat**: baseline assessment, three priority targets, consent/teach-back, and program readiness. It also stores the member's **daily entries** (draft → submit → review → versioned revision). It computes **M3 filling compliance** from those entries under versioned rules.

M3 lives here, not in reporting, because compliance needs the raw entry timestamps and revision history this service owns. Reporting receives the computed snapshots.

## Owned entities

| Entity                 | Key fields                                                                                                                                                                                   | Constraints                                |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `passport`             | id, memberId, hubId, status, issuedAt, issuedBy, templateVersion, version                                                                                                                    | **one active passport per member**         |
| `assessment_domain`    | id, code (e.g. sleep, nutrition, movement, stress, social), name, active, templateVersion                                                                                                    | catalogue                                  |
| `baseline`             | id, passportId, domainCode, values (jsonb), measuredAt, recordedBy, version                                                                                                                  | append-only versions                       |
| `target`               | id, passportId, priority (1–3), domainCode, description, metric, targetValue, dueDate, status                                                                                                | **max 3 active targets**                   |
| `consent`              | id, passportId, type (PROGRAM_COMMITMENT, DATA_USE), textVersion, acceptedAt, teachBackConfirmedBy, teachBackAt                                                                              |                                            |
| `readiness`            | id, passportId, checklist (jsonb), status, confirmedBy, confirmedAt, initialScheduleAt                                                                                                       |                                            |
| `daily_entry`          | id, passportId, memberId, **entryDate** (Asia/Jakarta date), status (`DRAFT`, `SUBMITTED`), answers (jsonb), templateVersion, **first_complete_at**, submittedAt, lateAt?, revision, version | **unique(memberId, entryDate)**            |
| `daily_entry_revision` | id, entryId, revision, answers, revisedAt, revisedBy, reason                                                                                                                                 | append-only                                |
| `entry_review`         | id, entryId, reviewerId, status (`PENDING`, `REVIEWED`, `NEEDS_FOLLOW_UP`), note, reviewedAt                                                                                                 |                                            |
| `compliance_rule`      | id, version, effectiveFrom, config (jsonb: expected days, cut-off time, grace, review SLA)                                                                                                   | versioned; never edited after use          |
| `compliance_snapshot`  | id, memberId, periodStart, periodEnd, ruleVersion, expected (E), completed (C), onTime (O), reviewed (V), rate, status (`OK`, `AT_RISK`, `N_A`)                                              | unique(memberId, periodStart, ruleVersion) |
| `member_projection`    | memberId, hubId, registrationStatus, membershipStatus, clinicalStatus, restrictionCodes[]                                                                                                    | from events                                |

> **E/C/O/V** is taken from the PO report (W6, "Dashboard M3: E/C/O/V"). This doc assumes **E**xpected, **C**ompleted, **O**n-time, re**V**iewed. Confirm against SRS M3.

## State machines

```mermaid
stateDiagram-v2
  [*] --> DRAFT: staff opens passport
  DRAFT --> BASELINE_RECORDED
  BASELINE_RECORDED --> TARGETS_SET
  TARGETS_SET --> CONSENTED: consent + teach-back
  CONSENTED --> ISSUED: readiness confirmed AND prerequisites valid
  ISSUED --> CLOSED: program closed / membership ended
```

```mermaid
stateDiagram-v2
  direction LR
  [*] --> DRAFT: member saves
  DRAFT --> DRAFT: autosave
  DRAFT --> SUBMITTED: submit (first_complete_at set once)
  SUBMITTED --> SUBMITTED: revision (new revision row; lateness preserved)
```

### Issuance prerequisites

All are checked in one transaction against projections. If a projection is stale (> 5 min), a fresh sync check is made to membership-service.

- `registrationStatus = VERIFIED`
- `membershipStatus = ACTIVE`
- `clinicalStatus ∈ {HIJAU, KUNING}` (policy to be confirmed)
- baseline recorded for all mandatory domains, 1–3 targets, consent accepted + teach-back confirmed, readiness confirmed

## API

| Method | Path                                       | Roles                                       | Notes                                           |
| ------ | ------------------------------------------ | ------------------------------------------- | ----------------------------------------------- |
| POST   | `/v1/passports`                            | ADMIN_CRM, HEALTH_COACH, DOKTER             | key; creates DRAFT                              |
| GET    | `/v1/passports/:id` / `?memberId=`         | staff (hub), MEMBER (self)                  |                                                 |
| PUT    | `/v1/passports/:id/baseline/:domain`       | ADMIN_CRM, HEALTH_COACH, DOKTER             | If-Match; versioned                             |
| PUT    | `/v1/passports/:id/targets`                | ADMIN_CRM, HEALTH_COACH, DOKTER             | max 3                                           |
| POST   | `/v1/passports/:id/consents`               | MEMBER (accept), staff (teach-back confirm) | key                                             |
| POST   | `/v1/passports/:id/readiness`              | ADMIN_CRM, HEALTH_COACH                     | key                                             |
| POST   | `/v1/passports/:id/issue`                  | ADMIN_CRM                                   | key; returns unmet prerequisites on 409         |
| GET    | `/v1/entries?memberId=&from=&to=`          | MEMBER (self), staff                        |                                                 |
| PUT    | `/v1/entries/:entryDate`                   | MEMBER (self)                               | upsert DRAFT for that date (idempotent by date) |
| POST   | `/v1/entries/:entryDate/submit`            | MEMBER (self)                               | key; idempotent, double submit → same result    |
| POST   | `/v1/entries/:id/revisions`                | MEMBER (self, within edit window), staff    | reason required after submit                    |
| GET    | `/v1/entries/review-queue`                 | HEALTH_COACH, ADMIN_CRM                     | backlog                                         |
| POST   | `/v1/entries/:id/review`                   | HEALTH_COACH                                |                                                 |
| GET    | `/v1/compliance/members/:memberId?period=` | staff, MEMBER (self)                        | latest snapshots                                |
| GET    | `/v1/compliance/hubs/:hubId?period=`       | staff                                       | E/C/O/V per member                              |
| POST   | `/internal/jobs/compliance-recompute`      | Cloud Scheduler                             | nightly + on demand                             |
| POST   | `/internal/jobs/entry-reminders`           | Cloud Scheduler                             | emits reminder events for missing entries       |

## Events

**Publishes:** `passport.created.v1`, `passport.issued.v1`, `passport.readiness_confirmed.v1`, `passport.entry_submitted.v1`, `passport.entry_revised.v1`, `passport.entry_missing.v1` (reminder trigger), `compliance.snapshot_updated.v1`, `audit.recorded.v1`
**Consumes:** `member.verified.v1`, `membership.activated.v1`, `membership.suspended.v1`, `membership.expired.v1`, `screening.decided.v1`

## Business rules & invariants

- **One active entry per member per date**, enforced by a unique constraint. `PUT /entries/:date` is an upsert.
- **A draft never counts as complete.** Only `SUBMITTED` entries count toward C.
- `first_complete_at` is set **once**, on the first submit. **Lateness is decided from `first_complete_at` and is not cleared by later revisions** (PO W6: "lateness does not disappear after revision").
- Double submit with the same `Idempotency-Key`, or on an already submitted entry, returns `200` with the existing entry and creates no duplicates (PO W4 gate).
- **E = 0 → status `N_A`**, never 0 % (PO W6).
- Compliance rules are **versioned**. A snapshot records the `ruleVersion` it used. Changing a rule never rewrites past snapshots unless an admin explicitly asks for a recompute.
- Compliance scores **never** affect clinical status. No call path to screening-service exists.
- A member cannot read another member's data. Every query is scoped by `memberId` from the JWT for the MEMBER role.

## Dependencies

- Sync (fallback only): membership-service `/internal/members/:id/membership-status`.

## Gate (W4/W6)

A verified member can have a Passport and daily entries once the prerequisites pass. Drafts aren't counted as complete. Double submit doesn't duplicate. Compliance passes the SRS samples.

## Open questions

- Passport template: domains, required baseline fields, daily entry questions (SRS M1).
- Exact compliance formula, cut-off time for "on time", grace window, review SLA (SRS M3).
- How long can a member edit a submitted entry?
- Review calendar: daily vs weekly coach review of entries.
