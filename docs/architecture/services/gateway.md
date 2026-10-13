# gateway (public BFF)

|                 |                                                                   |
| --------------- | ----------------------------------------------------------------- |
| **Type**        | Backend-for-Frontend, the only public Cloud Run service           |
| **Location**    | `apps/gateway`                                                    |
| **Database**    | none (stateless)                                                  |
| **Build weeks** | W1 (routing + auth), W4 (`/me/home`), W7 (Member 360°, hardening) |

## Purpose

The single entry point for the Expo app. It handles edge concerns (auth check, rate limiting, request IDs, CORS, security headers), routes `/v1/*` to the owning service, and provides a few **aggregation endpoints** so the app doesn't make many round trips over mobile networks.

The gateway holds **no business rules**. Every service still enforces its own authorization.

## Responsibilities

1. Verify the access JWT (JWKS from identity-service). Return `401` early on invalid or expired tokens. Enforce `mfa: true` for staff roles.
2. Rate limit (in-memory token bucket per IP and per `sub`). Stricter limits on `/v1/auth/*`.
3. Assign or propagate `x-request-id` and `traceparent`.
4. Route by path prefix to internal services using Google ID tokens (`internalClient`).
5. Aggregate data for screens that need it.
6. Serve combined OpenAPI docs at `/v1/docs` (non-prod only).
7. Check app version: if `X-App-Version` is below the minimum supported, return `426`, so the app can force an update.

## Route table

| Prefix                                                                    | Target                                                                 |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `/v1/auth/*`                                                              | identity-service (auth endpoints)                                      |
| `/v1/users/*`, `/v1/hubs/*`                                               | identity-service                                                       |
| `/v1/leads/*`, `/v1/registrations/*`, `/v1/members/*` (except `/360`)     | member-service                                                         |
| `/v1/screenings/*`, `/v1/referrals/*`                                     | screening-service                                                      |
| `/v1/packages/*`, `/v1/memberships/*`, `/v1/invoices/*`, `/v1/payments/*` | membership-service                                                     |
| `/v1/passports/*`, `/v1/entries/*`, `/v1/compliance/*`                    | passport-service                                                       |
| `/v1/enrollments/*`, `/v1/plans/*`, `/v1/tasks/*`, `/v1/reviews/*`        | program-service                                                        |
| `/v1/community/*`                                                         | community-service                                                      |
| `/v1/notifications/*`, `/v1/devices/*`                                    | notification-service                                                   |
| `/v1/dashboards/*`, `/v1/audit/*`, `/v1/exports/*`                        | reporting-service                                                      |
| `/v1/files/*`                                                             | owning service, chosen by `?owner=` (signed URL issuance is delegated) |

## Aggregation endpoints

| Method | Path                  | Roles  | Composes                                                                                                                                                                |
| ------ | --------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/v1/me`              | any    | identity (user, roles, hubs) + member (profile summary if `memberId`)                                                                                                   |
| GET    | `/v1/me/home`         | MEMBER | registration status, clinical safe summary, membership status, passport (today's entry state), program (this week's tasks), next community events, unread notifications |
| GET    | `/v1/staff/home`      | staff  | reporting-service action center (screening queue count, pending payments, review backlog, today's events)                                                               |
| GET    | `/v1/members/:id/360` | staff  | reporting-service Member 360° projection + a fresh status call to each owning service (fan-out in parallel, 1.5 s budget, partial results flagged)                      |

Aggregations run in parallel with `Promise.allSettled`. Each section returns `{ data } | { error: { code } }`, so one slow service doesn't break the screen.

## Non-functional

- Cloud Run: 1 vCPU / 512 MiB, concurrency 80. In prod, min-instances **1** is recommended (it hides cold-start fan-out; ~US$8–10/mo extra, flagged in [infrastructure.md](../infrastructure.md)).
- Timeouts: 10 s overall. Upstream timeout is 5 s, or 1.5 s inside aggregations.
- No retries on non-idempotent upstream calls. One retry on GET.

## Open questions

- Is there a minimum supported app version at launch (needed for the `426` policy)?
