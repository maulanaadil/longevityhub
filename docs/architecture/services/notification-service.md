# notification-service

> **As built:** not a separate service yet. The member-service `notifications` module owns `notifikasi` (in-app inbox, `jenis_notifikasi`) and `perangkat_push` (Expo push tokens). Other modules call `notify()` inside their own flow, and member-service sends push through the Expo API when `PUSH_TRANSPORT=expo`. Templates, preferences, reminders and receipts are **not built**.
>
> **Planned:** this is the **only** new service in the plan ([ADR-002](../README.md#adr-002-two-services-notification-is-the-only-planned-split)). Delivery has a different runtime profile from the request path (retries, provider receipts, quiet hours, scheduled sends, and later email, WhatsApp and SMS), so it runs on its own. The rest of this document is the target design.

|                     |                                                                                                    |
| ------------------- | -------------------------------------------------------------------------------------------------- |
| **Bounded context** | Delivering messages to users: channels, templates, preferences, inbox, receipts                    |
| **Location**        | `services/notification-service` (planned)                                                          |
| **Database**        | `notification_db`                                                                                  |
| **Owned status**    | delivery status                                                                                    |
| **When**            | Unscheduled. Extract when templates, reminders or receipts are built, or a second channel is added |

## Purpose

**The producer decides who and what; notification-service decides how and when.** member-service already knows the recipients when it calls `notify()` (the member, the hub's doctors, the assigned coach), so it keeps that logic. notification-service only delivers: it picks the template and channel, applies preferences and quiet hours, dedupes, retries, tracks receipts and keeps the inbox. It holds no copy of members, hubs or roles.

Email, WhatsApp and SMS are **outside the PO budget** for the MVP. The channel abstraction exists so they can be added later without changing producers.

## Owned entities

| Entity         | Key fields                                                                                                                                              | Constraints                                         |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `device`       | id, userId, expoPushToken, platform, appVersion, lastSeenAt, disabledAt                                                                                 | unique(expoPushToken)                               |
| `template`     | id, code (the `jenis_notifikasi`), channel, locale (`id`, `en`), title, body (generic text, no variables), version                                      | unique(code, channel, locale, version)              |
| `notification` | id, userId, templateCode, data (jsonb: deep link + IDs), channel, status (`QUEUED`, `SENT`, `FAILED`, `READ`), sendAfter, sentAt, readAt, sourceEventId | unique(sourceEventId, userId, templateCode): dedupe |
| `preference`   | userId, category (reminders, program, community, billing), pushEnabled, quietHours                                                                      |                                                     |

The tables get Indonesian names when built; `notifikasi` and `perangkat_push` move here with their data.

## How producers send

member-service gets a transactional outbox (`@repo/events`, as identity-service has) and `notify()` writes one `notification.requested.v1` row in the caller's transaction:

```json
{
  "type": "notification.requested.v1",
  "data": {
    "userIds": ["user_uuid"],
    "kind": "SESI_KOMUNITAS",
    "refs": { "eventId": "…" },
    "sendAfter": null
  }
}
```

The payload carries user IDs, a kind and reference IDs only, never names, clinical status or amounts (cross-cutting §2.3). So inbox and push text stay generic per kind ("Ada sesi komunitas baru"), and the deep link built from `refs` opens the detail in the app, where it is fetched with the user's token. identity-service may become a second producer later (invitations, password reset by email) through the same event; it is not designed for yet.

## Kinds (initial)

| Kind (`jenis_notifikasi`)       | Sent by member-service module | Recipient                     |
| ------------------------------- | ----------------------------- | ----------------------------- |
| New registration to verify      | `registration`                | Hub Admins of the hub         |
| Member ID issued                | `verification`                | member                        |
| Screening queued / result ready | `screening`                   | doctors of the hub / member   |
| Invoice issued or overdue       | `invoices`                    | member                        |
| Payment to verify / verified    | `invoices`                    | hub staff / member            |
| Membership active               | `membership`                  | member                        |
| Passport ready / entry missing  | `passport`                    | member                        |
| Entries or evidence to review   | `passport`, `program`         | assigned coach (daily digest) |
| Program started / review ready  | `program`                     | member                        |
| Community session / reminder    | `community`                   | members of the hub            |

## API

| Method  | Path                               | Roles           | Notes                                                       |
| ------- | ---------------------------------- | --------------- | ----------------------------------------------------------- |
| PUT     | `/v1/me/devices`                   | any             | register/refresh Expo push token (built today)              |
| DELETE  | `/v1/me/devices`                   | owner           | on sign-out (built today)                                   |
| GET     | `/v1/me/notifications?cursor=`     | any (own)       | inbox (built today)                                         |
| POST    | `/v1/me/notifications/read`        | owner           | built today                                                 |
| GET/PUT | `/v1/me/notifications/preferences` | owner           | planned                                                     |
| POST    | `/internal/events`                 | Pub/Sub push    | `notification.requested.v1` only                            |
| POST    | `/internal/jobs/scheduled`         | Cloud Scheduler | send rows whose `sendAfter` has passed (reminders, digests) |
| POST    | `/internal/jobs/receipts`          | Cloud Scheduler | poll Expo push receipts, disable dead tokens                |

## What moves when it is extracted

1. `notifikasi` and `perangkat_push`, with a one-off copy into `notification_db`.
2. The inbox and device routes; the gateway points `/v1/me/notifications` and `/v1/me/devices` at notification-service. The app and dashboard keep calling the same paths.
3. member-service `notify()` writes the outbox row instead of inserting `notifikasi` and calling Expo.
4. `PUSH_TRANSPORT` and the Expo access token move to notification-service.

## Business rules

- **No clinical or financial details in push payloads.** Push bodies are generic ("You have a new update"). Details are shown only in the app after auth.
- Dedupe on `(sourceEventId, userId, templateCode)`, so repeated event delivery never double-notifies.
- Respect quiet hours (default 21:00–06:00 WIB) for non-urgent categories.
- Coach and staff notifications are batched into digests to avoid noise.

## Dependencies

- External: Expo Push Service (free).
- No sync calls to other services; everything it needs arrives in the event.

## Open questions

- Language: Bahasa Indonesia only, or ID + EN?
- Is email needed in the MVP (staff invitations, password reset)? It is not in the budget.
