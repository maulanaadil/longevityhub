# notification-service

> **As built:** not a separate service. The member-service `notifications` module owns `notifikasi` (in-app inbox, `jenis_notifikasi`) and `perangkat_push` (Expo push tokens). Other modules call `notify()` inside their own flow, and member-service sends push through the Expo API when `PUSH_TRANSPORT=expo`. Templates, preferences, reminders and scheduled jobs are **not built**. The rest of this document is the target design.

|                     |                                                                                   |
| ------------------- | --------------------------------------------------------------------------------- |
| **Bounded context** | Outbound communication to users                                                   |
| **Location**        | `services/notification-service`                                                   |
| **Database**        | `notification_db`                                                                 |
| **Owned status**    | delivery status                                                                   |
| **Build weeks**     | W4 (push + inbox, entry reminders), W5–W7 (all domain notifications, preferences) |

## Purpose

Turns domain events into **push notifications** (Expo Push Service → APNs/FCM) and an **in-app inbox**. It also owns device tokens, templates and user preferences. Other services never send notifications directly. They emit domain events, and this service decides who to notify and what to say.

Email, WhatsApp and SMS are **outside the PO budget** for the MVP. The channel abstraction exists so they can be added later without changing producers.

## Owned entities

| Entity                 | Key fields                                                                                                                                   | Constraints                                         |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `device`               | id, userId, expoPushToken, platform, appVersion, lastSeenAt, disabledAt                                                                      | unique(expoPushToken)                               |
| `template`             | id, code (e.g. `ENTRY_REMINDER`), channel, locale (`id`, `en`), title, body (with `{{vars}}`), version                                       | unique(code, channel, locale, version)              |
| `notification`         | id, userId, templateCode, data (jsonb: deep link + IDs), channel, status (`QUEUED`, `SENT`, `FAILED`, `READ`), sentAt, readAt, sourceEventId | unique(sourceEventId, userId, templateCode): dedupe |
| `preference`           | userId, category (reminders, program, community, billing), pushEnabled, quietHours                                                           |                                                     |
| `recipient_projection` | memberId → userId, hubId; hub → staff userIds by role                                                                                        | from identity/member events                         |

## Event → notification mapping (initial)

| Event                                        | Recipient                                    | Template                                                               |
| -------------------------------------------- | -------------------------------------------- | ---------------------------------------------------------------------- |
| `registration.submitted.v1`                  | HUB_ADMINs of hub                            | New registration to verify                                             |
| `registration.correction_requested.v1`       | member                                       | Please fix your registration                                           |
| `member.verified.v1`                         | member                                       | Welcome, your Member ID                                                |
| `screening.requested.v1`                     | DOCTORs of hub                               | Screening queue item                                                   |
| `screening.decided.v1`                       | member                                       | Screening result available (safe wording, no status text in push body) |
| `invoice.issued.v1` / `invoice.overdue.v1`   | member                                       | Invoice / overdue reminder                                             |
| `payment.submitted.v1`                       | FINANCE of hub                               | Payment to verify                                                      |
| `payment.verified.v1`                        | member                                       | Payment approved/rejected                                              |
| `membership.activated.v1`                    | member                                       | Membership active                                                      |
| `passport.issued.v1`                         | member                                       | Your Paspor Sehat is ready                                             |
| `passport.entry_missing.v1`                  | member                                       | Daily entry reminder                                                   |
| `passport.entry_submitted.v1`                | assigned HEALTH_COACH (batched daily digest) | Entries awaiting review                                                |
| `program.started.v1` / `review.completed.v1` | member                                       | Program started / weekly review ready                                  |
| `task.evidence_submitted.v1`                 | HEALTH_COACH (digest)                        | Evidence to review                                                     |
| `community.event_published.v1`               | members of hub (opt-in)                      | New community event                                                    |
| `community.registered.v1`                    | member                                       | Registration confirmed + reminder 2 h before                           |

## API

| Method  | Path                                      | Roles           | Notes                                        |
| ------- | ----------------------------------------- | --------------- | -------------------------------------------- |
| POST    | `/v1/devices`                             | any             | register/refresh Expo push token             |
| DELETE  | `/v1/devices/:id`                         | owner           | on logout                                    |
| GET     | `/v1/notifications?cursor=`               | any (own)       | inbox                                        |
| POST    | `/v1/notifications/:id/read` / `read-all` | owner           |                                              |
| GET/PUT | `/v1/notifications/preferences`           | owner           |                                              |
| POST    | `/internal/events`                        | Pub/Sub push    | fan-in for all subscribed events             |
| POST    | `/internal/jobs/scheduled-reminders`      | Cloud Scheduler | e.g. event reminders                         |
| POST    | `/internal/jobs/receipts`                 | Cloud Scheduler | poll Expo push receipts, disable dead tokens |

## Business rules

- **No clinical or financial details in push payloads.** Push bodies are generic ("You have a new update"). Details are shown only in the app after auth.
- Dedupe on `(sourceEventId, userId, templateCode)`, so repeated event delivery never double-notifies.
- Respect quiet hours (default 21:00–06:00 WIB) for non-urgent categories.
- Coach and staff notifications are batched into digests to avoid noise.

## Dependencies

- External: Expo Push Service (free).

## Open questions

- Language: Bahasa Indonesia only, or ID + EN?
- Is email needed in the MVP (staff invitations, password reset)? It is not in the budget.
