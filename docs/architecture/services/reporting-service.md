# reporting-service

> **Not built.** Each service keeps its own `log_audit` table; there are no read models, dashboards, Member 360°, action center or exports yet. This document is the target design.

|                     |                                                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------------------------ |
| **Bounded context** | Read models, dashboards, central audit trail, exports                                                        |
| **Location**        | `services/reporting-service`                                                                                 |
| **Database**        | `reporting_db`                                                                                               |
| **Owned status**    | none (projections only, plus the audit store)                                                                |
| **Build weeks**     | W5 (audit sink), W6 (M3/M4/M5 dashboards), W7 (Member 360°, action center, exports), W8 (UAT report support) |

## Purpose

Builds **read-only projections** from events across all services, so staff screens (Member 360°, hub dashboards, action center) never need cross-service joins at request time. It is also the **central, append-only audit trail** and the only service that produces **exports**.

It never writes to another domain and never decides business state.

## Owned entities

| Entity                  | Purpose                                                                                                                                                                                                                                                                                              |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `member_360`            | one row per member: memberNumber, name, hubId, registrationStatus, clinicalStatus (+version, hasRestrictions), membershipStatus (+period), passportStatus, latest compliance (E/C/O/V), programStatus (+week, last review), community participation (last 4 weeks), last activity, open action flags |
| `hub_daily_stats`       | per hub per day: leads, registrations, verifications, screenings decided by status, invoices/payments, active members, entries submitted, reviews done, attendance                                                                                                                                   |
| `action_item`           | open work items derived from events: registration to verify, screening queued, payment to verify, entry review backlog, weekly review pending, referral open, duplicate candidate. Closed when the resolving event arrives                                                                           |
| `audit_log`             | append-only: id, occurredAt, source, actorUserId, actorRole, hubId, action, entity, entityId, before (jsonb), after (jsonb), reason, traceId. DB user has **INSERT/SELECT only**                                                                                                                     |
| `export_job`            | id, requestedBy, type, filters, status, objectKey, expiresAt                                                                                                                                                                                                                                         |
| `projection_checkpoint` | per event type: last processed `occurredAt` / ids, for rebuild                                                                                                                                                                                                                                       |

## API

| Method | Path                                           | Roles                               | Notes                                                                              |
| ------ | ---------------------------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------- |
| GET    | `/v1/dashboards/action-center`                 | staff                               | items filtered by role + hub                                                       |
| GET    | `/v1/dashboards/hubs/:hubId?from=&to=`         | SUPER_ADMIN_IT, ADMIN_CRM           | summary cards + trends                                                             |
| GET    | `/v1/dashboards/compliance?hubId=&period=`     | staff                               | M3 + M5 combined                                                                   |
| GET    | `/v1/dashboards/community?hubId=&weekStart=`   | staff                               | M4                                                                                 |
| GET    | `/v1/dashboards/finance?hubId=&from=&to=`      | FINANCE, SUPER_ADMIN_IT             | invoices, payments, overdue                                                        |
| GET    | `/v1/members/search?q=&hubId=&status…`         | staff                               | backed by `member_360`                                                             |
| GET    | `/internal/members/:id/360`                    | gateway                             | projection (gateway adds fresh status)                                             |
| GET    | `/v1/audit?entity=&entityId=&actor=&from=&to=` | SUPER_ADMIN_IT, ADMIN_CRM (own hub) |                                                                                    |
| POST   | `/v1/exports`                                  | SUPER_ADMIN_IT, ADMIN_CRM, FINANCE  | key; async CSV to bucket, signed URL valid for 5 min; **export itself is audited** |
| GET    | `/v1/exports/:id`                              | requester                           |                                                                                    |
| POST   | `/internal/events`                             | Pub/Sub push                        | consumes **all** topics                                                            |
| POST   | `/internal/jobs/rebuild/:projection`           | SUPER_ADMIN_IT (ops)                | replays from service snapshots (see below)                                         |

## Events

**Publishes:** `audit.recorded.v1` for exports and audit-log reads of sensitive entities.
**Consumes:** every integration event (see [cross-cutting.md §2.4](../cross-cutting.md#24-event-catalog)).

## Business rules

- Projections are **eventually consistent** (target lag < 10 s). Screens that need fresh status (Member 360° header) use the gateway, which overlays a live status call.
- Projection updates are idempotent (`processed_events`) and ordered by `aggregateVersion`. Stale events are ignored.
- **Rebuild strategy**: Pub/Sub doesn't keep history long, so each domain service provides `GET /internal/snapshots/:type?cursor=` to page through current state. Rebuild = truncate projection → load snapshots → resume events.
- Exports are filtered by the requester's role and hub. PII columns are included only for SUPER_ADMIN_IT/ADMIN_CRM. Clinical detail is never exported (status only).
- Audit retention: at least the period required by the retention policy (open question). The audit store is backed up with Cloud SQL PITR.

## Dependencies

- Storage: `reporting/exports/…`, with object lifecycle deleting exports after 24 h.

## Gate (W6–W8)

Compliance and attendance counts match the SRS samples. Member 360° shows all five modules linked by Member ID. The audit trail answers "who changed what, when" for every audited action.

## Open questions

- Which KPIs does management need for the UAT report and the next phase?
- Retention period for the audit log and exports.
