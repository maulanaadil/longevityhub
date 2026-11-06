# LongevityHub (Indonesia Longevity Community Hub)

TypeScript microservices backend for the ILCH CRM, one role-based Expo React Native app (`apps/mobile`) and a Next.js admin dashboard (`apps/dashboard`).

- Architecture blueprint: [docs/architecture](docs/architecture/README.md)
- Delivery phases: [docs/roadmap](docs/roadmap/README.md). **Phase 1 (simplified registration + first screening) is implemented**, see [phase-1-registration.md](docs/roadmap/phase-1-registration.md#implementation-status)

## What runs in Phase 1

| Workspace                       | Port | Purpose                                                                                                                             |
| ------------------------------- | ---- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `apps/gateway`                  | 8080 | Public BFF: token check, staff MFA enforcement, rate limits, routing, `/v1/me`, merged API docs (`/v1/docs`)                        |
| `services/identity-service`     | 8081 | Member sign-up, sign-in, refresh-token rotation, staff invitations + TOTP MFA, roles, hubs, JWKS                                    |
| `services/member-service`       | 8082 | Calon Member onboarding, Admin hub verification, Member ID, first screening (skrining awal) by the Doctor                           |
| `services/notification-service` | 8083 | In-app inbox, push device tokens, Expo push; consumes `notification.requested.v1` from member-service                               |
| `apps/mobile`                   | 8090 | Expo app (development build, Metro port): onboarding, member home, Skrining tab. See [apps/mobile/README.md](apps/mobile/README.md) |
| `apps/dashboard`                | 3000 | Next.js admin dashboard (staff sign-in with TOTP): verification queue. Server-side calls to the gateway (`GATEWAY_URL`)             |
| `packages/contracts`            | –    | Zod schemas: enums, DTOs, events, error codes (shared with the app)                                                                 |
| `packages/service-kit`          | –    | Hono app factory, auth guards, problem+json, idempotency, outbox/audit, DB helpers, logging                                         |
| `packages/events`               | –    | Outbox publisher, Pub/Sub / HTTP transports, idempotent consumer                                                                    |

Data and content are in **Bahasa Indonesia** (tables, columns, status values, error titles); code, API keys, events and logs are in English. See [the naming convention](docs/architecture/cross-cutting.md#7-language--naming-convention) and [glossary](docs/architecture/glossary.md).

## Prerequisites

- Bun 1.3.14, Node ≥ 24, Docker (Postgres, fake-gcs for payment proofs, Testcontainers)

## Local development

```sh
bun install
bun run infra:up                                   # Postgres :54321, fake-gcs :4443
docker compose exec -T postgres psql -U postgres < docker/postgres/notification-db.sql  # once, for a volume older than notification-service
for d in services/identity-service services/member-service services/notification-service apps/gateway; do cp -n $d/.env.example $d/.env; done
bun run db:migrate                                 # services also migrate on start in development
bun run seed                                       # identity: pilot hubs + HUB_LEAD, ADMIN_CRM, DOKTER per hub (prints TOTP secrets); member: DRAF packages
bun run dev                                        # gateway :8080, identity :8081, member :8082, notification :8083
```

- API docs: http://localhost:8080/v1/docs (each service also has `/docs`).
- Run the full journey (sign-up → onboarding → Admin verify → Member ID → Doctor screening decision) against the running stack:

  ```sh
  DEMO_ADMIN_TOTP_SECRET=<admincrm.jkt01 secret> DEMO_DOCTOR_TOTP_SECRET=<dokter.jkt01 secret> bun run --cwd apps/gateway demo
  ```

- member-service delivers `notification.requested.v1` to notification-service over HTTP locally (`EVENT_TRANSPORT=http`). identity-service logs its events locally (`EVENT_TRANSPORT=log`). The Pub/Sub emulator is optional (`docker compose --profile pubsub`).
- Seeded staff sign in with `Rahasia-Dev-123` plus a TOTP code (current code: `bun run --cwd services/identity-service totp <SECRET>`). Members sign up in the app or through `POST /v1/auth/sign-up` + `POST /v1/me/registration`.
- Mobile app: `apps/mobile` (Expo development build, Metro on `:8090`), tested manually (steps in `apps/mobile/README.md`).

## Quality gates

```sh
bun run lint
bun run check-types
bun run test        # unit + integration (Testcontainers Postgres) + gateway end-to-end
bun run build       # tsdown bundles in */dist
```

New columns or tables: edit the owning module's `src/modules/<tag>/schema.ts` → `bun run db:generate` → commit the migration and update the glossary.

## Container image

One Dockerfile for every service:

```sh
docker build --build-arg SERVICE=member-service --build-arg SERVICE_DIR=services/member-service -t member-service .
```

In production, migrations run as a separate step (`node dist/db/migrate.mjs`, a Cloud Run job) before deploy, and services require `INTERNAL_AUTH_MODE=google` and `JWT_PRIVATE_JWK` from Secret Manager.
