# program-service

> **As built:** not a separate service. The member-service `program` module owns `program_member` (`status_program`: `MENUNGGU_PROGRAM` → `MENUNGGU_PERSETUJUAN` → `PERLU_REVISI` / `PILIH_COACH` → `MENUNGGU_JADWAL` → `BERJALAN`) and `versi_program` (the doctor's exercise, diet and supplement plan, approved or rejected by the member). The `coaching` module books coaching sessions. Weekly tasks, evidence, reviews, M5 compliance and closure are **not built**. Routes and columns: [member-service](./member-service.md#program-order-after-ketentuan--persetujuan); flow: [golden-path C and E](../golden-path.md#c-agreements--program-order--coach-choice-flows-0506). The rest of this document is the target design.

|                     |                                                                                                   |
| ------------------- | ------------------------------------------------------------------------------------------------- |
| **Bounded context** | 12-week Hub program: plan, tasks, evidence, coach review, evaluation                              |
| **Location**        | `services/program-service`                                                                        |
| **Database**        | `program_db`                                                                                      |
| **Owned status**    | **program_status**                                                                                |
| **Flow / SRS**      | 06 Program 12 Minggu, 07 Evaluasi & Penutupan · **M5** Kepatuhan Program Hub                      |
| **Build weeks**     | W4–W5 (enrollment, plan, tasks, evidence, review), W6 (compliance basis), W7 (closure, hardening) |

## Purpose

Runs each member's personal **12-week program**. It enrolls the member, builds a **versioned health plan**, turns the plan into weekly **task instances**, collects **evidence**, runs **weekly coach reviews**, and closes the program with an evaluation and recommendations.

## Owned entities

| Entity              | Key fields                                                                                                                                                | Constraints                                |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `enrollment`        | id, memberId, hubId, passportId, coachId, status, startDate, endDate (start + 12w), currentWeek, version                                                  | **one non-terminal enrollment per member** |
| `plan_version`      | id, enrollmentId, version, createdBy, reason, effectiveFromWeek, payload (jsonb: goals tied to passport targets, task templates, restriction-aware notes) | append-only; unique(enrollmentId, version) |
| `task_template`     | id, planVersionId, code, title, frequency (DAILY, WEEKLY, ONCE), weekFrom, weekTo, evidenceRequired (bool), evidenceType                                  |                                            |
| `task_instance`     | id, enrollmentId, templateId, planVersion, week, dueDate, status, completedAt, exceptionReason                                                            | unique(enrollmentId, templateId, dueDate)  |
| `evidence`          | id, taskInstanceId, memberId, type (PHOTO, NOTE, NUMBER, FILE), value, objectKey, submittedAt                                                             |                                            |
| `weekly_review`     | id, enrollmentId, week, coachId, status (`PENDING`, `COMPLETED`), summary, memberFacingNote, flags[], completedAt                                         | unique(enrollmentId, week)                 |
| `program_exception` | id, enrollmentId, type (PAUSE, TASK_WAIVER, EXTENSION), reason, approvedBy, from, to                                                                      |                                            |
| `evaluation`        | id, enrollmentId, complianceSummary (jsonb), outcomes (jsonb), reassessmentRequested, recommendations, closedBy, closedAt                                 | one per enrollment                         |
| `member_projection` | memberId, hubId, membershipStatus, clinicalStatus, restrictionCodes[], passportStatus, readinessConfirmed                                                 | from events                                |
| `coach_roster`      | userId, hubId                                                                                                                                             | from `role.assigned.v1`                    |

## State machines

```mermaid
stateDiagram-v2
  [*] --> ENROLLED: staff enrolls
  ENROLLED --> READY: readiness confirmed + plan v1 published
  READY --> RUNNING: start date reached / staff starts
  RUNNING --> PAUSED: exception approved / membership suspended
  PAUSED --> RUNNING
  RUNNING --> EVALUATION: week 12 ends
  EVALUATION --> COMPLETED: evaluation closed
  ENROLLED --> WITHDRAWN
  RUNNING --> WITHDRAWN
```

```mermaid
stateDiagram-v2
  direction LR
  [*] --> UPCOMING
  UPCOMING --> DUE: dueDate reached
  DUE --> DONE: evidence/mark done
  DUE --> MISSED: grace passed (job)
  DUE --> WAIVED: exception
  UPCOMING --> WAIVED
```

### Start gate (`READY → RUNNING`)

- `membershipStatus = ACTIVE`
- `passportStatus = ISSUED` **and** `readinessConfirmed = true`
- `clinicalStatus ≠ MERAH` and not `PENDING`
- plan v1 published, coach assigned

**HIJAU alone does not start a program** (SRS). A program never runs without readiness (PO W5).

## API

| Method | Path                                                          | Roles                       | Notes                                            |
| ------ | ------------------------------------------------------------- | --------------------------- | ------------------------------------------------ |
| POST   | `/v1/enrollments`                                             | ADMIN_CRM                   | key; assign coach                                |
| GET    | `/v1/enrollments?memberId=&coachId=&status=`                  | staff, MEMBER (self)        |                                                  |
| POST   | `/v1/enrollments/:id/start` / `pause` / `resume` / `withdraw` | ADMIN_CRM, HEALTH_COACH     | gate check; reason for pause/withdraw            |
| POST   | `/v1/enrollments/:id/plans`                                   | HEALTH_COACH                | key; new plan version (reason required after v1) |
| GET    | `/v1/enrollments/:id/plans/:version`                          | staff, MEMBER (self)        |                                                  |
| GET    | `/v1/tasks?enrollmentId=&week=`                               | MEMBER (self), HEALTH_COACH | "Program Saya"                                   |
| POST   | `/v1/tasks/:id/evidence`                                      | MEMBER (self)               | key; upload URL for files                        |
| POST   | `/v1/tasks/:id/complete`                                      | MEMBER (self), HEALTH_COACH | key                                              |
| POST   | `/v1/tasks/:id/waive`                                         | HEALTH_COACH                | reason                                           |
| GET    | `/v1/reviews/queue`                                           | HEALTH_COACH                | per-coach pending weekly reviews                 |
| POST   | `/v1/reviews/:enrollmentId/weeks/:week`                       | HEALTH_COACH                | key; complete review                             |
| POST   | `/v1/enrollments/:id/evaluation`                              | HEALTH_COACH, ADMIN_CRM     | closes program                                   |
| POST   | `/internal/jobs/materialize-tasks`                            | Cloud Scheduler             | daily: create next tasks, mark DUE/MISSED        |
| POST   | `/internal/jobs/week-rollover`                                | Cloud Scheduler             | weekly: advance week, create review rows         |

## Events

**Publishes:** `program.enrolled.v1`, `program.started.v1`, `program.paused.v1`, `program.resumed.v1`, `program.plan_versioned.v1`, `task.evidence_submitted.v1`, `task.missed.v1`, `review.completed.v1`, `program.completed.v1`, `program.withdrawn.v1`, `audit.recorded.v1`
**Consumes:** `membership.activated.v1`, `membership.suspended.v1` (→ auto-pause), `membership.expired.v1`, `screening.decided.v1` (MERAH → pause + flag coach), `passport.issued.v1`, `passport.readiness_confirmed.v1`, `role.assigned.v1`

## Business rules & invariants

- **Tasks that are not yet due are never counted as failures.** Only `MISSED` counts against compliance. `UPCOMING` and `WAIVED` are excluded from the denominator.
- Plan changes create a new `plan_version`. Existing task instances keep their `planVersion`. Only future tasks are regenerated.
- A coach can act only on enrollments where they are the assigned coach, or as ADMIN_CRM of the hub.
- Restriction codes from screening are shown on the plan editor. A task template can declare `contraindicatedRestrictions[]`. Publishing a plan that conflicts with them is blocked unless a DOKTER override is recorded.
- Program compliance (M5 basis: done / (due − waived)) is computed here and exposed. It never changes clinical status.
- Every task completion, waiver, review and plan change is audited.

## Dependencies

- Sync: none on the write path.
- Storage: `program/{hubId}/{memberId}/evidence/…`

## Gate (W5/W6)

Program prerequisites gate activation. Tasks and reviews can be traced in the audit log. The member sees tasks, and the coach reviews the first weeks.

## Open questions

- Task catalogue and criteria (SRS M5). Are tasks fixed per program or personalised per member?
- Grace period before a DUE task becomes MISSED.
- Evaluation content: which re-assessments (link to a new screening version?) and the recommendation template.
- Can a member enroll in a second 12-week cycle?
