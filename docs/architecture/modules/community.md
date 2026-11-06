# `community` module (member-service)

> **As built:** not a separate service. The member-service `community` module owns `acara_komunitas` (weekly sessions, optionally a series, with an image in `gambar_acara_komunitas`, `status_jadwal`), and `peserta_acara` (`kehadiran`: `HADIR`, `TIDAK_HADIR`, `IZIN`). Members with a `BERJALAN` program are enrolled automatically; there is no member sign-up or capacity yet. Sessions can be edited until they start. Routes and rules: [member-service](../services/member-service.md#program-order-after-ketentuan--persetujuan). The rest of this document is the target design. It stays in this module ([ADR-002](../README.md#adr-002-two-services-notification-is-the-only-planned-split)); entity names are design names.

|                     |                                                                                 |
| ------------------- | ------------------------------------------------------------------------------- |
| **Bounded context** | Weekly community activities: calendar, sign-up, capacity, attendance            |
| **Location**        | `services/member-service/src/modules/community`                                 |
| **Database**        | `member_db`                                                                     |
| **Owned status**    | event status, registration status, attendance status                            |
| **Flow / SRS**      | 06 (community part) · **M4** Komunitas Mingguan                                 |
| **Build weeks**     | W5–W6 (events, registration, attendance), W7 (participation summary, hardening) |

## Purpose

Lets hubs publish weekly community activities and lets members register or cancel. Staff record **attendance (H = hadir/present, A = absen/absent)**. The module produces **weekly participation summaries** per member and per hub.

## Owned entities

| Entity                  | Key fields                                                                                                                                                                                                             | Constraints                                                            |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `community_event`       | id, hubId, title, category, description, location, startsAt, endsAt, capacity, registrationOpensAt, registrationClosesAt, status, eligibility (jsonb: membership required, restriction exclusions), createdBy, version |                                                                        |
| `event_registration`    | id, eventId, memberId, status (`REGISTERED`, `CANCELLED`, `WAITLISTED`), registeredAt, cancelledAt                                                                                                                     | **unique(eventId, memberId)**                                          |
| `attendance`            | id, eventId, memberId, status (`H`, `A`), recordedBy, recordedAt, correctedFrom?                                                                                                                                       | **unique(eventId, memberId)**                                          |
| `event_counter`         | eventId, registeredCount                                                                                                                                                                                               | updated with a conditional `UPDATE … WHERE registeredCount < capacity` |
| `participation_summary` | id, memberId, hubId, weekStart, registered, attended, absent, rate                                                                                                                                                     | unique(memberId, weekStart)                                            |

## State machines

```mermaid
stateDiagram-v2
  direction LR
  [*] --> DRAFT
  DRAFT --> PUBLISHED
  PUBLISHED --> FULL: capacity reached
  FULL --> PUBLISHED: cancellation frees a seat
  PUBLISHED --> CANCELLED
  PUBLISHED --> COMPLETED: endsAt passed
  FULL --> COMPLETED
```

## API

| Method     | Path                                                 | Roles                            | Notes                                                      |
| ---------- | ---------------------------------------------------- | -------------------------------- | ---------------------------------------------------------- |
| GET        | `/v1/community/events?hubId=&from=&to=`              | any (members: their hubs)        | calendar                                                   |
| POST/PATCH | `/v1/community/events`                               | ADMIN_CRM, HEALTH_COACH          | If-Match on PATCH; capacity can't go below registeredCount |
| POST       | `/v1/community/events/:id/publish` / `cancel`        | ADMIN_CRM, HEALTH_COACH          |                                                            |
| POST       | `/v1/community/events/:id/registrations`             | MEMBER (self), staff (on behalf) | key; eligibility + capacity check                          |
| DELETE     | `/v1/community/events/:id/registrations/me`          | MEMBER                           | cancel before cutoff                                       |
| GET        | `/v1/community/events/:id/participants`              | staff                            |                                                            |
| PUT        | `/v1/community/events/:id/attendance`                | ADMIN_CRM, HEALTH_COACH          | bulk `{memberId, status}`; corrections audited             |
| GET        | `/v1/community/participation?memberId=&weekStart=`   | staff, MEMBER (self)             |                                                            |
| GET        | `/v1/community/participation/hubs/:hubId?weekStart=` | staff                            | weekly M4 summary                                          |
| POST       | `/internal/jobs/weekly-summary`                      | Cloud Scheduler                  | Monday 01:00 WIB                                           |
| POST       | `/internal/jobs/complete-events`                     | Cloud Scheduler                  | hourly                                                     |

## Module boundaries

- **Reads** `membership` (active period), `program` (`BERJALAN`, for today's auto-enrolment) and `screening` (restriction codes) for eligibility.
- **Read by** `reporting` (participation summaries).
- **Notifies** through `notify()`: new session for the hub (opt-in), registration confirmed, reminder 2 h before.

## Business rules & invariants

- **Capacity is never exceeded.** The seat is taken by a conditional atomic update on `event_counter` in the same transaction as the registration insert. If the update affects 0 rows, the registration returns `409 EVENT_FULL` (or WAITLISTED if waitlists are enabled).
- **Registered ≠ attended.** Attendance is a separate table. Participation rate = attended / registered for past events. A registered member with no attendance record is shown as "not recorded", not as present.
- Registration and attendance are unique per member per event, enforced by DB constraints.
- Eligibility: active membership required (configurable per event). Events that list a restriction code exclude members who have it (e.g. high-intensity activity).
- Attendance can be corrected only by staff, and every correction is audited with the previous value.

## Gate (W6)

Attendance passes the SRS sample scenarios. Registration ≠ attendance. Capacity is never exceeded.

## Open questions

- Waitlist needed in MVP?
- Cancellation cutoff and no-show policy.
- Can non-members or candidates join community events (lead nurturing)?
