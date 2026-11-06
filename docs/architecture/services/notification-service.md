# notification-service

> **As built (7 Nov 2026):** extracted from member-service ([ADR-002](../README.md#adr-002-two-services-notification-is-the-only-planned-split)). It owns the in-app inbox and push device tokens, consumes `notification.requested.v1` from member-service, and sends push through the Expo API. Templates, preferences, quiet hours, scheduled sends and receipt polling are **planned** (see the end of this document).

|                     |                                                             |
| ------------------- | ----------------------------------------------------------- |
| **Bounded context** | Delivering messages to users: inbox, push devices, channels |
| **Location**        | `services/notification-service`, one module `notifications` |
| **Database**        | `notification_db`                                           |
| **Port (local)**    | `8083`                                                      |
| **Consumes**        | `notification.requested.v1` from member-service             |
| **Publishes**       | nothing                                                     |

## Purpose

**The producer decides who and what; notification-service decides how and when.** member-service knows the recipients when it calls `notify()` (the member, the hub's doctors, the assigned coach) and writes the lock-screen-safe copy, so it keeps that logic. notification-service only delivers: it stores the inbox row, sends push to the user's devices and forgets dead tokens. It holds no copy of members, hubs or roles.

## Owned tables

| Table              | Code name       | Columns                                                                                                       |
| ------------------ | --------------- | ------------------------------------------------------------------------------------------------------------- |
| `notifikasi`       | `notifications` | `id_event_sumber`, `user_id`, `hub_id`, `jenis` (`jenis_notifikasi`), `judul`, `isi`, `tautan`, `dibaca_pada` |
| `perangkat_push`   | `pushDevices`   | `user_id`, `token` (unique), `platform`                                                                       |
| `processed_events` | —               | `event_id` of every consumed event (idempotency)                                                              |

`notifikasi` is unique on (`id_event_sumber`, `user_id`), so one event gives each user one row.

## How member-service sends

`notify()` runs after the business transaction commits and writes one `notification.requested.v1` row to member-service's `outbox`. The publisher delivers it to `POST /internal/events` (`EVENT_TRANSPORT=http` locally, `pubsub` when deployed):

```json
{
  "type": "notification.requested.v1",
  "source": "member-service",
  "data": {
    "userIds": ["user_uuid"],
    "hubId": "hub_uuid",
    "type": "SESI_KOMUNITAS",
    "title": "Anda terdaftar di sesi komunitas",
    "body": "Sabtu, 14 November, 07.00 di Hub Jakarta. …",
    "target": { "kind": "COMMUNITY_EVENT", "id": "…" }
  }
}
```

The copy is lock-screen safe: no names, health status or amounts (cross-cutting §2.3). The app opens the detail from `target` and fetches it with the user's token.

On delivery the consumer records the event in `processed_events` and inserts the inbox rows in one transaction, then sends push **after commit**. A redelivered event is a no-op. A push failure is logged and the event is still acknowledged: the inbox row is the source of truth.

## API

| Method | Path                        | Roles                        | Notes                                  |
| ------ | --------------------------- | ---------------------------- | -------------------------------------- |
| GET    | `/v1/me/notifications`      | any signed-in user           | latest 50 + unread count               |
| POST   | `/v1/me/notifications/read` | any signed-in user           | `notificationIds`, or all when omitted |
| PUT    | `/v1/me/devices`            | any signed-in user           | register this phone's Expo push token  |
| DELETE | `/v1/me/devices`            | any signed-in user           | forget the token on sign-out           |
| POST   | `/internal/events`          | internal (`requireInternal`) | Pub/Sub push or local `http` transport |

The gateway routes `/v1/me/notifications` and `/v1/me/devices` here; the app calls them through `api.notification.v1.notifications`.

## Business rules

- **No clinical or financial details in push payloads.** Push mirrors the inbox copy; details stay in the app after auth.
- A device token belongs to whoever signed in last on that phone. The app re-registers its token on every launch.
- A token Expo reports as `DeviceNotRegistered` is deleted.

## Configuration

| Variable                   | Default                 | Notes                                                      |
| -------------------------- | ----------------------- | ---------------------------------------------------------- |
| `PORT`                     | `8083`                  |                                                            |
| `DATABASE_URL`             | —                       | `notification_db`                                          |
| `IDENTITY_URL`             | `http://localhost:8081` | JWKS for user tokens                                       |
| `PUSH_TRANSPORT`           | `expo`                  | `log` only logs                                            |
| `EXPO_ACCESS_TOKEN`        | —                       | when enhanced push security is on                          |
| `INTERNAL_ALLOWED_CALLERS` | —                       | `google` mode: member-service and Pub/Sub service accounts |
| `INTERNAL_AUDIENCE`        | —                       | `google` mode: required, this service's URL                |

## Planned

| Item                                                           | Notes                                                           |
| -------------------------------------------------------------- | --------------------------------------------------------------- |
| Preferences (`GET/PUT /v1/me/notifications/preferences`)       | per category push on/off, quiet hours (default 21:00–06:00 WIB) |
| Scheduled sends (`sendAfter`, `POST /internal/jobs/scheduled`) | reminders and coach digests                                     |
| Receipts (`POST /internal/jobs/receipts`)                      | poll Expo push receipts, disable dead tokens                    |
| Templates and other channels                                   | email, WhatsApp, SMS; outside the PO budget for the MVP         |
| identity-service as a producer                                 | invitations and password reset by email, through the same event |

## Open questions

- Language: Bahasa Indonesia only, or ID + EN?
- Is email needed in the MVP (staff invitations, password reset)? It is not in the budget.
