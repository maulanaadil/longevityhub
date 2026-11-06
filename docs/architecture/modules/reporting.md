# `reporting` module (member-service)

> **Not built.** Each service keeps its own `log_audit` table; there are no dashboards, Member 360°, action center or exports yet. This document is the target design. Reporting is a member-service module, not a service ([ADR-002](../README.md#adr-002-two-services-notification-is-the-only-planned-split)): every domain table it needs is already in `member_db`, so it queries them directly instead of building projections from events.

|                     |                                                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------------------------ |
| **Bounded context** | Dashboards, Member 360°, action center, audit view, exports                                                  |
| **Location**        | `services/member-service/src/modules/reporting`                                                              |
| **Database**        | `member_db` (reads every module's tables; owns only `export_job`)                                            |
| **Owned status**    | none                                                                                                         |
| **Build weeks**     | W5 (audit view), W6 (M3/M4/M5 dashboards), W7 (Member 360°, action center, exports), W8 (UAT report support) |

## Purpose

Answers the staff screens (Member 360°, hub dashboards, action center) with **read-only SQL over `member_db`**, hub-scoped like every other query. It reads the audit trail in `log_audit` and is the only module that produces **exports**.

It never writes another module's tables and never decides business state.

## What it reads and owns

| Name          | Kind                     | Purpose                                                                                                                                                                                                                                                                  |
| ------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Member 360°   | query                    | one member: Member ID, name, hub, registration status, clinical status (+ restrictions), membership period, passport status, latest compliance (E/C/O/V), program status (+ week, last review), community participation (last 4 weeks), last activity, open action items |
| Hub stats     | query (SQL view if slow) | per hub per day: registrations, verifications, screenings decided by status, invoices/payments, active members, entries submitted, reviews done, attendance                                                                                                              |
| Action center | query                    | open work, derived from current state: registrations to verify, screenings queued, payments to verify, entry review backlog, weekly reviews pending, referrals open                                                                                                      |
| Audit view    | query over `log_audit`   | member-service audit rows; identity-service rows through an internal read when needed                                                                                                                                                                                    |
| `export_job`  | table (owned)            | id, requestedBy, type, filters, status, objectKey, expiresAt                                                                                                                                                                                                             |

## API

| Method | Path                                           | Roles                               | Notes                                                                              |
| ------ | ---------------------------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------- |
| GET    | `/v1/dashboards/action-center`                 | staff                               | items filtered by role + hub                                                       |
| GET    | `/v1/dashboards/hubs/:hubId?from=&to=`         | SUPER_ADMIN_IT, ADMIN_CRM           | summary cards + trends                                                             |
| GET    | `/v1/dashboards/compliance?hubId=&period=`     | staff                               | M3 + M5 combined                                                                   |
| GET    | `/v1/dashboards/community?hubId=&weekStart=`   | staff                               | M4                                                                                 |
| GET    | `/v1/dashboards/finance?hubId=&from=&to=`      | FINANCE, SUPER_ADMIN_IT             | invoices, payments, overdue                                                        |
| GET    | `/v1/members/search?q=&hubId=&status…`         | staff                               | `pg_trgm` search over `profil_member`                                              |
| GET    | `/v1/members/:id/360`                          | staff                               | Member 360° query, always current                                                  |
| GET    | `/v1/audit?entity=&entityId=&actor=&from=&to=` | SUPER_ADMIN_IT, ADMIN_CRM (own hub) |                                                                                    |
| POST   | `/v1/exports`                                  | SUPER_ADMIN_IT, ADMIN_CRM, FINANCE  | key; async CSV to bucket, signed URL valid for 5 min; **export itself is audited** |
| GET    | `/v1/exports/:id`                              | requester                           |                                                                                    |

## Module boundaries

- **Reads** every member-service module's tables. Writes only `export_job` and `log_audit` (exports and reads of sensitive entities are audited).

## Business rules

- Every screen reads current state, so there is no lag, no rebuild and no projection to keep in sync. If a dashboard query gets slow, add an index or a SQL view first; a read replica comes before any read model.
- Exports are filtered by the requester's role and hub. PII columns are included only for SUPER_ADMIN_IT/ADMIN_CRM. Clinical detail is never exported (status only).
- Audit retention: at least the period required by the retention policy (open question). The audit store is backed up with Cloud SQL PITR.

## Dependencies

- Storage: `reporting/exports/…`, with object lifecycle deleting exports after 24 h.

## Gate (W6–W8)

Compliance and attendance counts match the SRS samples. Member 360° shows all five modules linked by Member ID. The audit trail answers "who changed what, when" for every audited action.

## Open questions

- Which KPIs does management need for the UAT report and the next phase?
- Retention period for the audit log and exports.
