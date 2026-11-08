# gateway (public BFF)

|              |                                               |
| ------------ | --------------------------------------------- |
| **Type**     | Backend-for-Frontend, the only public service |
| **Location** | `apps/gateway` (`src/app.ts`)                 |
| **Database** | none (stateless)                              |
| **Port**     | `8080` locally                                |

## Purpose

The single entry point for the Expo app and the staff dashboard. It handles edge concerns (JWT check, rate limiting, request IDs, security headers), forwards `/v1/*` to the owning service, and composes `GET /v1/me`.

The gateway holds **no business rules**. Every service still enforces its own authorization.

## Responsibilities (built)

1. Verify the access JWT against identity-service's JWKS and return `401` early. Public routes: `POST /v1/auth/sign-up|sign-in|refresh|sign-out|accept-invitation|reset-password` `GET /v1/hubs` and `POST /v1/payments/midtrans/notification` (authenticated by its Midtrans signature in member-service).
2. Enforce MFA for staff: a staff token with `mfa: false` may only call `/v1/auth/mfa/*`, `/v1/users/me` and `/v1/me`.
3. Rate limit in memory per instance: sign-up per IP per hour, sign-in per IP per minute, every other `/v1` route per user per minute.
4. Assign or propagate `x-request-id`; forward `traceparent`, `idempotency-key` and `if-match`.
5. Forward by path prefix with `fetch` (10 s timeout). The user's token travels as both `Authorization` and `x-user-authorization`; when Cloud Run IAM is on, `Authorization` carries the Google ID token instead.
6. Merge the services' OpenAPI documents at `/v1/openapi.json` and serve `/v1/docs` when docs are enabled.

## Route table

`ROUTES` in `src/app.ts` is an explicit list; the first matching prefix wins and anything else returns `404`. `/internal/*` is never exposed.

| Prefix                                                                                                                                                                                                                                   | Target               |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| `/v1/auth`, `/v1/users`, `/v1/hubs`, `/v1/sessions`                                                                                                                                                                                      | identity-service     |
| `/v1/me/registration`, `/v1/me/screening`, `/v1/me/agreements`, `/v1/me/invoices`, `/v1/me/passport-data`, `/v1/me/schedules`, `/v1/me/onboarding`, `/v1/me/baseline`, `/v1/me/program`, `/v1/me/community-events`, `/v1/me/coaching`    | member-service       |
| `/v1/registrations`, `/v1/screenings`, `/v1/schedules`, `/v1/invoices`, `/v1/packages`, `/v1/coaches`, `/v1/doctors`, `/v1/memberships`, `/v1/passports`, `/v1/members`, `/v1/programs`, `/v1/community-events`, `/v1/payments/midtrans` | member-service       |
| `/v1/me/notifications`, `/v1/me/devices`                                                                                                                                                                                                 | notification-service |

A new member-service module needs its prefixes added here. `/v1/memberships` is still listed but member-service has no route under it, so it answers `404` from the service.

## Aggregation endpoints

| Method | Path     | Roles | Composes                                                                                   |
| ------ | -------- | ----- | ------------------------------------------------------------------------------------------ |
| GET    | `/v1/me` | any   | identity `GET /v1/users/me` + member `GET /v1/me/registration` (members only), in parallel |

Each section returns `{ data } | { error: { code, status } }`, so one slow service doesn't break the screen. An `UNAUTHENTICATED` user section fails the whole call.

### Planned

| Method | Path                  | Roles  | Composes                                                                                            |
| ------ | --------------------- | ------ | --------------------------------------------------------------------------------------------------- |
| GET    | `/v1/me/home`         | MEMBER | registration, clinical safe summary, membership, passport, program, community, unread notifications |
| GET    | `/v1/staff/home`      | staff  | action center counts from the member-service `reporting` module                                     |
| GET    | `/v1/members/:id/360` | staff  | Member 360° from the member-service `reporting` module, one upstream call                           |

Also planned: an `X-App-Version` check that returns `426` below the minimum supported version, and one retry on upstream GETs.

## Non-functional

- Upstream timeout 10 s (`upstreamTimeoutMs`); a network failure returns `UPSTREAM_UNAVAILABLE`.
- Planned on Cloud Run: 1 vCPU / 512 MiB, concurrency 80, min-instances **1** in prod (~US$8–10/mo, see [infrastructure.md](../infrastructure.md)).

## Open questions

- Is there a minimum supported app version at launch (needed for the `426` policy)?
