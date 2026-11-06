# screening-service

> **As built:** this service is not built. The first screening (`skrining_awal`) lives in the member-service `screening` module: the member fills health info and books a `SKRINING` visit, and a `DOKTER` records the result (`status_kesehatan` `HIJAU` / `KUNING` / `MERAH`, `arahan_skrining`, notes) and closes it (`MENUNGGU_SKRINING` → `SELESAI`). This document describes the future home of screening, built when the full clinical flow (H/K/M versions, exam form, referrals) arrives.

|                     |                                                                                        |
| ------------------- | -------------------------------------------------------------------------------------- |
| **Bounded context** | Clinical screening & referral                                                          |
| **Location**        | `services/screening-service`                                                           |
| **Database**        | `screening_db` (most sensitive DB in the platform)                                     |
| **Owned status**    | **clinical_status**: `PENDING`, `HIJAU` (green), `KUNING` (yellow), `MERAH` (red)      |
| **Flow / SRS**      | 03 Screening Klinis                                                                    |
| **Build weeks**     | W2 (queue + initial exam form), W3 (H/K/M decision, versions, referrals, restrictions) |

## Purpose

Records the doctor's clinical screening and decision. **The system does not diagnose.** Only `DOKTER` (Doctor / Clinical Lead) can set Hijau/Kuning/Merah, restrictions, monitoring, and referrals. All other services see only a **safe summary**.

## Owned entities

| Entity               | Key fields                                                                                                                               | Constraints                                |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `screening`          | id, memberId, hubId, status (`QUEUED`, `IN_PROGRESS`, `DECIDED`, `CANCELLED`), requestedAt, assignedDoctorId, scheduledAt                | one open screening per member              |
| `screening_exam`     | id, screeningId, formVersion, answers (jsonb, validated by versioned Zod schema), vitals (jsonb), redFlags[]                             | form schema versioned                      |
| `screening_decision` | id, screeningId, memberId, **version**, clinicalStatus (HIJAU/KUNING/MERAH), rationale (encrypted), decidedBy, decidedAt, supersedesId   | **append-only**; unique(memberId, version) |
| `restriction`        | id, decisionId, code (catalogue), note, validUntil                                                                                       |                                            |
| `monitoring_plan`    | id, decisionId, frequency, nextReviewAt, instructions                                                                                    |                                            |
| `referral`           | id, decisionId, memberId, target (specialist/facility), reason, urgency, status (`OPEN`, `SENT`, `COMPLETED`, `CLOSED`), letterObjectKey |                                            |
| `clinical_document`  | id, screeningId, type (lab, ECG, letter), objectKey                                                                                      | bucket prefix `screening/` only            |
| `member_projection`  | memberId, hubId, memberNumber, registrationStatus                                                                                        | from `member.verified.v1`                  |

## State machines

```mermaid
stateDiagram-v2
  [*] --> QUEUED: member.verified (auto) / admin request
  QUEUED --> IN_PROGRESS: doctor opens
  IN_PROGRESS --> DECIDED: doctor saves decision
  QUEUED --> CANCELLED
  DECIDED --> [*]
```

```mermaid
stateDiagram-v2
  [*] --> PENDING
  PENDING --> HIJAU
  PENDING --> KUNING
  PENDING --> MERAH
  HIJAU --> KUNING: re-assessment (new version)
  KUNING --> HIJAU
  KUNING --> MERAH
  MERAH --> KUNING
  MERAH --> HIJAU
```

Every transition on the clinical state machine is a **new `screening_decision` version**. Existing rows are never updated.

## API

| Method    | Path                                          | Roles                           | Notes                                                                                                                                  |
| --------- | --------------------------------------------- | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| GET       | `/v1/screenings/queue`                        | DOKTER, ADMIN_CRM (counts only) | hub-scoped                                                                                                                             |
| POST      | `/v1/screenings`                              | ADMIN_CRM, DOKTER               | request (re)screening                                                                                                                  |
| GET       | `/v1/screenings/:id`                          | DOKTER                          | full detail                                                                                                                            |
| PUT       | `/v1/screenings/:id/exam`                     | **DOKTER**                      | save exam draft (If-Match)                                                                                                             |
| POST      | `/v1/screenings/:id/decision`                 | **DOKTER**                      | key; creates decision version + restrictions + monitoring + referrals                                                                  |
| GET       | `/v1/members/:memberId/clinical-history`      | DOKTER                          | all versions                                                                                                                           |
| GET       | `/v1/members/:memberId/clinical-summary`      | staff (hub), MEMBER (self)      | **safe summary**: status, restriction codes + member-friendly text, next review date, open referral yes/no. No rationale, no exam data |
| GET/PATCH | `/v1/referrals`, `/v1/referrals/:id`          | DOKTER                          | status updates, letter upload URL                                                                                                      |
| GET       | `/internal/members/:memberId/clinical-status` | internal                        | for gateway Member 360° freshness                                                                                                      |

## Events

**Publishes:** `screening.requested.v1`, `screening.decided.v1` (memberId, version, status, hasRestrictions, restrictionCodes[], referralRequired), `referral.created.v1`, `referral.closed.v1`, `audit.recorded.v1`
**Consumes:** `member.verified.v1` → create projection + auto-queue a screening (policy flag)

## Business rules & invariants

- Writes to exam, decision, restriction and referral need the `DOKTER` role **and** a hub assignment that matches the member's hub. This is checked in both the guard and the repository. (PO gate W2: "screening can only be saved by a doctor.")
- **MERAH never activates anything automatically.** **HIJAU does not start a program automatically.** Downstream services decide using their own gates (SRS p.4, 14–15, 31).
- Decisions are immutable. A correction is a new version with `supersedesId` and a mandatory reason.
- No score from passport, program or community can write to this service. There is no endpoint that accepts it.
- The decision `rationale` and exam answers are encrypted at application level. They never appear in events, logs or audit diffs (audit stores `[clinical]` plus decision ID/version).
- Red-flag rules may **suggest** a status in the UI, for example "has red flag → suggest MERAH". The doctor must explicitly confirm.

## Dependencies

- Sync: none on the write path.
- Storage: `screening/{hubId}/{memberId}/…`. Download URLs are issued only to DOKTER.

## Gate (W2/W3)

Only doctors can save. Doctor-only access restriction is tested. A RED scenario doesn't activate membership. History of changes is visible.

## Open questions

- Red-flag catalogue, restriction catalogue, exam form fields and format (SRS).
- Referral targets list. Is a referral letter generated (PDF) or uploaded?
- Is a screening auto-queued on `member.verified`, or does an admin trigger it?
- Re-assessment cadence at program end (flow 07).
